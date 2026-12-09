package service

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"unicode"

	"golang.org/x/crypto/bcrypt"

	"github.com/maket12/issues-tracker/backend/internal/domain"
)

// PasswordHasher turns a plain password into the hash that is stored in Users.passwdHash.
type PasswordHasher interface {
	Hash(password string) (string, error)
}

// BcryptHasher is the production PasswordHasher. Cost 0 means bcrypt.DefaultCost.
type BcryptHasher struct{ Cost int }

func (h BcryptHasher) Hash(password string) (string, error) {
	cost := h.Cost
	if cost == 0 {
		cost = bcrypt.DefaultCost
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), cost)
	if err != nil {
		return "", err
	}
	return string(hash), nil
}

// AuthService manages accounts and active login tokens for this process.
type AuthService struct {
	users        UserRepository
	roles        RoleRepository
	hasher       PasswordHasher
	mu           sync.RWMutex
	userByToken  map[string]string
	tokensByUser map[string]map[string]struct{}
}

func NewAuthService(users UserRepository, roles RoleRepository, hasher PasswordHasher) *AuthService {
	return &AuthService{
		users: users, roles: roles, hasher: hasher,
		userByToken:  make(map[string]string),
		tokensByUser: make(map[string]map[string]struct{}),
	}
}

// Register implements MA-1: register(name, email, password).
func (s *AuthService) Register(ctx context.Context, name, email, password string) (*domain.User, error) {
	// Input is validated first so that nothing is looked up or hashed for a request that cannot succeed.
	problems := map[string]string{}
	name, email = domain.NormaliseProfile(name, email, problems)
	if !strongPassword(password) {
		problems["password"] = "must be 8-72 characters and contain letters and digits"
	}
	if len(problems) > 0 {
		return nil, &domain.ValidationError{Fields: problems}
	}

	// UserRepository.existsByEmail(email) -> false
	taken, err := s.users.ExistsByEmail(ctx, email)
	if err != nil {
		return nil, fmt.Errorf("check e-mail: %w", err)
	}
	if taken {
		return nil, domain.ErrEmailTaken
	}

	// RoleRepository.findDefaultRole() -> defaultRole
	defaultRole, err := s.roles.FindDefaultRole(ctx)
	if errors.Is(err, domain.ErrNotFound) {
		return nil, domain.ErrNoDefaultRole
	}
	if err != nil {
		return nil, fmt.Errorf("find default role: %w", err)
	}

	// defaultRole.getPermissions() -> permissionsList
	// Guard: registering must never hand out the right to assign roles.
	if slices.Contains(defaultRole.GetPermissions(), domain.ManageRoles) {
		return nil, domain.ErrUnsafeDefaultRole
	}

	passwdHash, err := s.hasher.Hash(password)
	if err != nil {
		return nil, fmt.Errorf("hash password: %w", err)
	}

	// new User(name, email, passwdHash, defaultRole)
	newUser, err := domain.NewUser(name, email, passwdHash, defaultRole)
	if err != nil {
		return nil, err
	}

	// newUser.getEmail() -> email, then UserRepository.save(newUser) -> registeredUser
	registered, err := s.users.Save(ctx, newUser)
	if errors.Is(err, domain.ErrEmailTaken) { // lost a race against another registration
		return nil, err
	}
	if err != nil {
		return nil, fmt.Errorf("save user %q: %w", newUser.GetEmail(), err)
	}
	return registered, nil
}

// Login implements MA-2 (Log in): login(email, password).
func (s *AuthService) Login(ctx context.Context, email, password string) (string, *domain.User, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" || password == "" {
		return "", nil, domain.ErrInvalidCredentials
	}

	// UserRepository.findByEmail(email) -> user
	user, err := s.users.FindByEmail(ctx, email)
	if errors.Is(err, domain.ErrNotFound) {
		return "", nil, domain.ErrInvalidCredentials
	}
	if err != nil {
		return "", nil, fmt.Errorf("find user by e-mail: %w", err)
	}

	// user.checkPasswd(password) -> true
	if !user.CheckPasswd(password) {
		return "", nil, domain.ErrInvalidCredentials
	}

	// user.getRole() -> role
	role := user.GetRole()
	// role.hasPermission(VIEW_ISSUE) -> true
	if !role.HasPermission(domain.ViewIssue) {
		return "", nil, domain.ErrForbidden
	}

	if user.ID == "" {
		return "", nil, domain.ErrUnauthorized
	}
	var secret [24]byte
	if _, err := rand.Read(secret[:]); err != nil {
		return "", nil, fmt.Errorf("generate token: %w", err)
	}
	token := hex.EncodeToString(secret[:])
	s.mu.Lock()
	defer s.mu.Unlock()
	s.userByToken[token] = user.ID
	if s.tokensByUser[user.ID] == nil {
		s.tokensByUser[user.ID] = make(map[string]struct{})
	}
	s.tokensByUser[user.ID][token] = struct{}{}
	return token, user, nil
}

func (s *AuthService) Authenticate(ctx context.Context, token string) (*domain.User, error) {
	s.mu.RLock()
	userID, found := s.userByToken[token]
	s.mu.RUnlock()
	if !found {
		return nil, domain.ErrNotFound
	}
	return s.users.FindByID(ctx, userID)
}

// Logout revokes all active tokens for this user.
func (s *AuthService) Logout(_ context.Context, user *domain.User) (bool, error) {
	if user == nil || strings.TrimSpace(user.ID) == "" {
		return false, domain.ErrUnauthorized
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	tokens := s.tokensByUser[user.ID]
	for token := range tokens {
		delete(s.userByToken, token)
	}
	delete(s.tokensByUser, user.ID)
	return len(tokens) > 0, nil
}

// strongPassword: 8-72 bytes (bcrypt ignores everything after 72), at least one letter and one digit.
func strongPassword(p string) bool {
	if len(p) < 8 || len(p) > 72 {
		return false
	}
	var letter, digit bool
	for _, r := range p {
		switch {
		case unicode.IsLetter(r):
			letter = true
		case unicode.IsDigit(r):
			digit = true
		}
	}
	return letter && digit
}
