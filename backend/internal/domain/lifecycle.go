package domain

import (
	"errors"
	"slices"
	"strings"
)

// Lifecycle is the status graph of all issues: the statuses and the transitions allowed between them.
type Lifecycle struct {
	changes  []RuleChange
	statuses []*Status
	rules    []*TransitionRule
}

// RestoreLifecycle rebuilds the stored lifecycle; LifecycleRepository implementations use it.
func RestoreLifecycle(statuses []*Status, rules []*TransitionRule) *Lifecycle {
	return &Lifecycle{statuses: slices.Clone(statuses), rules: slices.Clone(rules)}
}

func (l *Lifecycle) GetStatuses() []*Status { return slices.Clone(l.statuses) }

func (l *Lifecycle) GetRules() []*TransitionRule { return slices.Clone(l.rules) }

// AddStatus registers a status. Names must be unique (compared case-insensitively).
func (l *Lifecycle) AddStatus(status *Status) error {
	if status == nil {
		return NewValidation("name", "is required")
	}
	for _, existing := range l.statuses {
		if strings.EqualFold(strings.TrimSpace(existing.Name), strings.TrimSpace(status.Name)) {
			return ErrStatusExists
		}
	}
	l.statuses = append(l.statuses, status)
	return nil
}

// AddTransitionRule adds a transition; a second rule for the same pair of statuses is refused.
func (l *Lifecycle) AddTransitionRule(rule *TransitionRule) error {
	if rule == nil {
		return NewValidation("transition", "is required")
	}
	if l.FindRule(rule.From, rule.To) != nil {
		return ErrTransitionExists
	}
	l.rules = append(l.rules, rule)
	l.changes = append(l.changes, RuleChange{Rule: rule, Create: true})
	return nil
}

// FindRule returns the rule for the transition from -> to, or nil when there is none.
func (l *Lifecycle) FindRule(from, to *Status) *TransitionRule {
	for _, rule := range l.rules {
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
func (l *Lifecycle) CheckTransition(issue *Issue, user *User, target *Status) (bool, error) {
	current := issue.GetStatus() // issue.getStatus() -> currentStatus
	if current == nil {
		return false, errors.New("domain: the issue has no status")
	}
	rule := l.FindRule(current, target) // lifecycle.findRule(currentStatus, targetStatus), rule.matches(...)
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

func (l *Lifecycle) Changes() []RuleChange { return slices.Clone(l.changes) }

func (l *Lifecycle) ConfigureRule(rule *TransitionRule, roles []*Role, allowAuthor, replace bool) {
	if replace {
		for _, role := range rule.GetAllowedRoles() {
			rule.RemoveRole(role)
		}
	}
	for _, role := range roles {
		rule.AddRole(role)
	}
	rule.SetAllowAuthor(allowAuthor)
	l.changes = append(l.changes, RuleChange{Rule: rule, Roles: slices.Clone(roles), Replace: replace})
}
