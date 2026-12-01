package service

import (
	"context"
	"strings"
	"sync"

	"github.com/maket12/issues-tracker/backend/internal/domain"
)

// BoardQuery describes one board request. The primary endpoint needs no previous request.
type BoardQuery struct {
	AssigneeID, SprintID string
	Attribute, Direction string
}

type BoardIssueReader interface {
	FindVisible(ctx context.Context, userID, assigneeID, sprintID string) ([]*domain.Issue, error)
}

type BoardService struct {
	issues BoardIssueReader
	mu     sync.RWMutex
	// Only legacy /filter followed by /sort needs to remember a selection.
	selection map[string]BoardQuery
}

func NewBoardService(issues BoardIssueReader) *BoardService {
	return &BoardService{issues: issues, selection: make(map[string]BoardQuery)}
}

func (s *BoardService) QueryBoard(ctx context.Context, q BoardQuery, user *domain.User) (map[string][]*domain.Issue, error) {
	if user == nil {
		return nil, domain.ErrUnauthorized
	}
	if !user.HasPermission(domain.ViewIssue) {
		return nil, domain.ErrForbidden
	}
	issues, err := s.issues.FindVisible(ctx, user.ID, strings.TrimSpace(q.AssigneeID), strings.TrimSpace(q.SprintID))
	if err != nil {
		return nil, err
	}
	board := domain.NewBoard(user.ID, issues)
	if q.Attribute != "" || q.Direction != "" {
		if _, err := board.SortBy(q.Attribute, q.Direction); err != nil {
			return nil, err
		}
	}
	return board.GetColumns(), nil
}

func (s *BoardService) ViewBoard(ctx context.Context, user *domain.User) (map[string][]*domain.Issue, error) {
	return s.FilterBoard(ctx, "", "", user)
}

func (s *BoardService) FilterBoard(ctx context.Context, assigneeID, sprintID string, user *domain.User) (map[string][]*domain.Issue, error) {
	q := BoardQuery{AssigneeID: assigneeID, SprintID: sprintID}
	columns, err := s.QueryBoard(ctx, q, user)
	if err == nil {
		s.mu.Lock()
		if assigneeID == "" && sprintID == "" {
			delete(s.selection, user.ID)
		} else {
			s.selection[user.ID] = q
		}
		s.mu.Unlock()
	}
	return columns, err
}
func (s *BoardService) SortBoard(ctx context.Context, attribute, direction string, user *domain.User) (map[string][]*domain.Issue, error) {
	if user == nil {
		return nil, domain.ErrUnauthorized
	}
	if strings.TrimSpace(attribute) == "" {
		return nil, domain.NewValidation("attribute", "is required")
	}
	s.mu.RLock()
	q := s.selection[user.ID]
	s.mu.RUnlock()
	q.Attribute, q.Direction = attribute, direction
	return s.QueryBoard(ctx, q, user)
}
