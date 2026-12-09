package domain

import (
	"errors"
	"slices"
	"strings"
)

// IssueRoadGraph is the status graph of all issues: the statuses and the transitions allowed between them.
type IssueRoadGraph struct {
	changes  []RuleChange
	statuses []*Status
	rules    []*TransitionRule
}

// RestoreIssueRoadGraph rebuilds the stored graph; IssueRoadGraphRepository implementations use it.
func RestoreIssueRoadGraph(statuses []*Status, rules []*TransitionRule) *IssueRoadGraph {
	return &IssueRoadGraph{statuses: slices.Clone(statuses), rules: slices.Clone(rules)}
}

func (g *IssueRoadGraph) GetStatuses() []*Status { return slices.Clone(g.statuses) }

func (g *IssueRoadGraph) GetRules() []*TransitionRule { return slices.Clone(g.rules) }

// AddStatus registers a status. Names must be unique (compared case-insensitively).
func (g *IssueRoadGraph) AddStatus(status *Status) error {
	if status == nil {
		return NewValidation("name", "is required")
	}
	for _, existing := range g.statuses {
		if strings.EqualFold(strings.TrimSpace(existing.Name), strings.TrimSpace(status.Name)) {
			return ErrStatusExists
		}
	}
	g.statuses = append(g.statuses, status)
	return nil
}

// AddTransitionRule adds a transition; a second rule for the same pair of statuses is refused.
func (g *IssueRoadGraph) AddTransitionRule(rule *TransitionRule) error {
	if rule == nil {
		return NewValidation("transition", "is required")
	}
	if g.FindRule(rule.From, rule.To) != nil {
		return ErrTransitionExists
	}
	g.rules = append(g.rules, rule)
	g.changes = append(g.changes, RuleChange{Rule: rule, Create: true})
	return nil
}

// FindRule returns the rule for the transition from -> to, or nil when there is none.
func (g *IssueRoadGraph) FindRule(from, to *Status) *TransitionRule {
	for _, rule := range g.rules {
		if rule.Matches(from, to) {
			return rule
		}
	}
	return nil
}

// CheckTransition implements LC-5 (verify transition right): may the user move the issue from its
// current status to the target status?
//
//	true, nil                          the transition is allowed
//	false, ErrTransitionNotAllowed     no such transition exists in the graph
//	false, ErrForbidden                the transition exists, but the user does not satisfy its rule
func (g *IssueRoadGraph) CheckTransition(issue *Issue, user *User, target *Status) (bool, error) {
	current := issue.GetStatus() // issue.getStatus() -> currentStatus
	if current == nil {
		return false, errors.New("domain: the issue has no status")
	}
	rule := g.FindRule(current, target) // graph.findRule(currentStatus, targetStatus), rule.matches(...)
	if rule == nil {
		return false, ErrTransitionNotAllowed
	}
	if !rule.IsAllowedFor(user, issue) { // rule.isAllowedFor(user, issue)
		return false, ErrForbidden
	}
	return true, nil
}

type RuleChange struct {
	Rule    *TransitionRule
	Create  bool
	Replace bool
	Roles   []*Role
}

func (g *IssueRoadGraph) Changes() []RuleChange { return slices.Clone(g.changes) }

func (g *IssueRoadGraph) ConfigureRule(rule *TransitionRule, roles []*Role, allowAuthor, replace bool) {
	if replace {
		for _, role := range rule.GetAllowedRoles() {
			rule.RemoveRole(role)
		}
	}
	for _, role := range roles {
		rule.AddRole(role)
	}
	rule.SetAllowAuthor(allowAuthor)
	g.changes = append(g.changes, RuleChange{Rule: rule, Roles: slices.Clone(roles), Replace: replace})
}
