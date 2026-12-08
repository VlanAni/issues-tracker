package service

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/maket12/issues-tracker/backend/internal/domain"
)

// IssueRoadGraphRepository stores the status graph. There is only one graph: it holds every status and
// every transition.
type IssueRoadGraphRepository interface {
	GetIssueRoadGraph(ctx context.Context) (*domain.IssueRoadGraph, error)

	// Save stores the transitions of the graph with their roles and allowAuthor flags and returns the
	// graph as stored. Statuses are stored by StatusRepository and must already exist. Only changes made to this snapshot are written.
	Save(ctx context.Context, graph *domain.IssueRoadGraph) (*domain.IssueRoadGraph, error)
}

// IssueRoadGraphService implements LC-1 (define statuses), LC-2 (define allowed transitions) and
// LC-3 (set transition rules). Changing an issue's status (LC-4, LC-5) is IssueService.ChangeIssueStatus.
type IssueRoadGraphService struct {
	graphs   IssueRoadGraphRepository
	statuses StatusRepository
	roles    RoleRepository
}

func NewIssueRoadGraphService(graphs IssueRoadGraphRepository, statuses StatusRepository, roles RoleRepository) *IssueRoadGraphService {
	return &IssueRoadGraphService{graphs: graphs, statuses: statuses, roles: roles}
}

// DefineStatus implements LC-1: defineStatus(statusName, user).
func (s *IssueRoadGraphService) DefineStatus(ctx context.Context, statusName string, user *domain.User) (*domain.Status, error) {
	if err := requireIssueRoadGraphRights(user); err != nil {
		return nil, err
	}

	// IssueRoadGraphRepository.getIssueRoadGraph() -> graph
	graph, err := s.graphs.GetIssueRoadGraph(ctx)
	if err != nil {
		return nil, fmt.Errorf("get graph: %w", err)
	}

	// new Status(statusName), newStatus.getName() -> statusName
	newStatus, err := domain.NewStatus(statusName)
	if err != nil {
		return nil, err
	}
	name := newStatus.GetName()

	// graph.addStatus(newStatus): rejects a duplicated name
	if err := graph.AddStatus(newStatus); err != nil {
		return nil, err
	}

	// StatusRepository.save(newStatus) -> savedStatus
	savedStatus, err := s.statuses.Save(ctx, newStatus)
	if errors.Is(err, domain.ErrStatusExists) { // taken by someone else after the graph was read
		return nil, err
	}
	if err != nil {
		return nil, fmt.Errorf("save status %q: %w", name, err)
	}

	// IssueRoadGraphRepository.save(graph) -> updatedIssueRoadGraph
	if _, err := s.graphs.Save(ctx, graph); err != nil {
		return nil, fmt.Errorf("save graph: %w", err)
	}
	return savedStatus, nil
}

// DefineTransition implements LC-2: defineTransition(fromId, toId, user).
func (s *IssueRoadGraphService) DefineTransition(ctx context.Context, fromID, toID string, user *domain.User) (*domain.TransitionRule, error) {
	if err := requireIssueRoadGraphRights(user); err != nil {
		return nil, err
	}

	// StatusRepository.findById(fromId) -> fromStatus, findById(toId) -> toStatus
	problems := map[string]string{}
	fromStatus, err := s.findStatus(ctx, problems, "fromId", fromID)
	if err != nil {
		return nil, err
	}
	toStatus, err := s.findStatus(ctx, problems, "toId", toID)
	if err != nil {
		return nil, err
	}
	if len(problems) > 0 {
		return nil, &domain.ValidationError{Fields: problems}
	}

	// IssueRoadGraphRepository.getIssueRoadGraph() -> graph
	graph, err := s.graphs.GetIssueRoadGraph(ctx)
	if err != nil {
		return nil, fmt.Errorf("get graph: %w", err)
	}

	// graph.findRule(fromStatus, toStatus) -> null
	if graph.FindRule(fromStatus, toStatus) != nil {
		return nil, domain.ErrTransitionExists
	}

	// new TransitionRule(fromStatus, toStatus), graph.addTransitionRule(rule)
	rule, err := domain.NewTransitionRule(fromStatus, toStatus)
	if err != nil {
		return nil, err
	}
	if err := graph.AddTransitionRule(rule); err != nil {
		return nil, err
	}

	// IssueRoadGraphRepository.save(graph) -> updatedIssueRoadGraph
	updated, err := s.graphs.Save(ctx, graph)
	if err != nil {
		return nil, fmt.Errorf("save graph: %w", err)
	}
	return storedRule(updated, fromStatus, toStatus, rule), nil
}

// SetTransitionRules implements LC-3: setTransitionRules(fromStatus, toStatus, roleId, allowAuthor, user).
// The role is added to the roles allowed to make the transition; allowAuthor tells whether the author of
// an issue may make it regardless of role.
func (s *IssueRoadGraphService) SetTransitionRules(ctx context.Context, fromStatus, toStatus *domain.Status,
	roleID string, allowAuthor bool, user *domain.User) (*domain.TransitionRule, error) {

	if err := requireIssueRoadGraphRights(user); err != nil {
		return nil, err
	}

	// IssueRoadGraphRepository.getIssueRoadGraph() -> graph
	graph, err := s.graphs.GetIssueRoadGraph(ctx)
	if err != nil {
		return nil, fmt.Errorf("get graph: %w", err)
	}

	// graph.findRule(fromStatus, toStatus) -> rule (rule.matches(...) is asked inside)
	rule := graph.FindRule(fromStatus, toStatus)
	if rule == nil {
		return nil, fmt.Errorf("transition %s -> %s: %w", fromStatus.GetName(), toStatus.GetName(), domain.ErrNotFound)
	}

	// RoleRepository.findById(roleId) -> allowedRole
	roleID = strings.TrimSpace(roleID)
	if roleID == "" {
		return nil, domain.NewValidation("roleId", "is required")
	}
	allowedRole, err := s.roles.FindByID(ctx, roleID)
	if errors.Is(err, domain.ErrNotFound) {
		return nil, domain.NewValidation("roleId", fmt.Sprintf("unknown role %q", roleID))
	}
	if err != nil {
		return nil, fmt.Errorf("find role: %w", err)
	}

	// rule.addRole(allowedRole)
	graph.ConfigureRule(rule, []*domain.Role{allowedRole}, allowAuthor, false)

	// IssueRoadGraphRepository.save(graph) -> savedIssueRoadGraph
	saved, err := s.graphs.Save(ctx, graph)
	if err != nil {
		return nil, fmt.Errorf("save graph: %w", err)
	}
	return storedRule(saved, fromStatus, toStatus, rule), nil
}

// SetTransitionRulesByID is SetTransitionRules for callers that only know status ids (HTTP): the statuses
// are looked up first, as in LC-2.
func (s *IssueRoadGraphService) SetTransitionRulesByID(ctx context.Context, fromID, toID, roleID string,
	allowAuthor bool, user *domain.User) (*domain.TransitionRule, error) {

	if err := requireIssueRoadGraphRights(user); err != nil {
		return nil, err
	}
	problems := map[string]string{}
	fromStatus, err := s.findStatus(ctx, problems, "fromId", fromID)
	if err != nil {
		return nil, err
	}
	toStatus, err := s.findStatus(ctx, problems, "toId", toID)
	if err != nil {
		return nil, err
	}
	if len(problems) > 0 {
		return nil, &domain.ValidationError{Fields: problems}
	}
	return s.SetTransitionRules(ctx, fromStatus, toStatus, roleID, allowAuthor, user)
}

// requireIssueRoadGraphRights: user.hasPermission(CONFIGURE_LIFECYCLE) -> role.hasPermission(CONFIGURE_LIFECYCLE)
func requireIssueRoadGraphRights(user *domain.User) error {
	if user == nil {
		return domain.ErrUnauthorized
	}
	if !user.HasPermission(domain.ConfigureIssueRoadGraph) {
		return domain.ErrForbidden
	}
	return nil
}

// findStatus looks a status up by id; a missing or unknown id becomes a validation problem.
func (s *IssueRoadGraphService) findStatus(ctx context.Context, problems map[string]string, field, id string) (*domain.Status, error) {
	id = strings.TrimSpace(id)
	if id == "" {
		problems[field] = "is required"
		return nil, nil
	}
	status, err := s.statuses.FindByID(ctx, id)
	if errors.Is(err, domain.ErrNotFound) {
		problems[field] = fmt.Sprintf("unknown status %q", id)
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("find status: %w", err)
	}
	return status, nil
}

// storedRule returns the rule as it was stored, falling back to the one that was saved.
func storedRule(saved *domain.IssueRoadGraph, from, to *domain.Status, fallback *domain.TransitionRule) *domain.TransitionRule {
	if saved != nil {
		if rule := saved.FindRule(from, to); rule != nil {
			return rule
		}
	}
	return fallback
}

// ReplaceTransitionRulesByID replaces the complete set selected by the graph editor.
func (s *IssueRoadGraphService) ReplaceTransitionRulesByID(ctx context.Context, fromID, toID string, roleIDs []string, allowAuthor bool, user *domain.User) (*domain.TransitionRule, error) {
	if err := requireIssueRoadGraphRights(user); err != nil {
		return nil, err
	}
	graph, err := s.graphs.GetIssueRoadGraph(ctx)
	if err != nil {
		return nil, err
	}
	from, to := &domain.Status{ID: fromID}, &domain.Status{ID: toID}
	rule := graph.FindRule(from, to)
	if rule == nil {
		return nil, domain.ErrNotFound
	}
	roles := make([]*domain.Role, 0, len(roleIDs))
	for _, id := range roleIDs {
		role, err := s.roles.FindByID(ctx, strings.TrimSpace(id))
		if errors.Is(err, domain.ErrNotFound) {
			return nil, domain.NewValidation("roleIds", "unknown role: "+id)
		}
		if err != nil {
			return nil, err
		}
		roles = append(roles, role)
	}
	graph.ConfigureRule(rule, roles, allowAuthor, true)
	saved, err := s.graphs.Save(ctx, graph)
	if err != nil {
		return nil, err
	}
	return storedRule(saved, from, to, rule), nil
}
