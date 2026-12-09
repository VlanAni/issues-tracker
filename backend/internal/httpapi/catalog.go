package httpapi

import (
	"context"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/maket12/issues-tracker/backend/internal/domain"
)

type Catalog interface {
	IssueTypes(context.Context) ([]domain.Reference, error)
	Priorities(context.Context) ([]domain.Reference, error)
	Users(context.Context) ([]domain.Reference, error)
	Roles(context.Context) ([]domain.Reference, error)
	Sprints(context.Context) ([]domain.Reference, error)
}
type IssueRoadGraphReader interface {
	GetIssueRoadGraph(context.Context) (*domain.IssueRoadGraph, error)
}
type SprintReader interface {
	FindByID(context.Context, string) (*domain.Sprint, error)
}

func WithCatalog(catalog Catalog, graph IssueRoadGraphReader, sprints SprintReader) RouterOption {
	return func(c *routerConfig) { c.catalog, c.graphReader, c.sprintReader = catalog, graph, sprints }
}

func catalogRoutes(r chi.Router, c routerConfig) {
	r.Get("/issue-types", references(c.catalog.IssueTypes))
	r.Get("/priorities", references(c.catalog.Priorities))
	r.Get("/users", references(c.catalog.Users))
	r.Get("/roles", references(c.catalog.Roles))
	r.Get("/sprints", references(c.catalog.Sprints))
	r.Get("/sprints/{id}", func(w http.ResponseWriter, r *http.Request) {
		user := UserFrom(r.Context())
		sprint, err := c.sprintReader.FindByID(r.Context(), chi.URLParam(r, "id"))
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, toSprintDTO(sprint, user))
	})
	r.Get("/lifecycle", func(w http.ResponseWriter, r *http.Request) {
		graph, err := c.graphReader.GetIssueRoadGraph(r.Context())
		if err != nil {
			writeError(w, err)
			return
		}
		statuses := []refDTO{}
		transitions := []transitionDTO{}
		for _, s := range graph.GetStatuses() {
			statuses = append(statuses, refDTO{ID: s.ID, Name: s.Name})
		}
		for _, rule := range graph.GetRules() {
			transitions = append(transitions, toTransitionDTO(rule))
		}
		writeJSON(w, http.StatusOK, map[string]any{"statuses": statuses, "transitions": transitions})
	})
}

func references(list func(context.Context) ([]domain.Reference, error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		rows, err := list(r.Context())
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, rows)
	}
}

// All protected routes share the same guard, including reads backed by the catalogs.
func requireUser(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if UserFrom(r.Context()) == nil {
			writeError(w, domain.ErrUnauthorized)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		next.ServeHTTP(w, r)
	})
}
