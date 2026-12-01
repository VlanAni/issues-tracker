package repository

import (
	"context"

	"github.com/jmoiron/sqlx"
	"github.com/maket12/issues-tracker/backend/internal/domain"
)

type CatalogRepo struct{ db *sqlx.DB }

func NewCatalogRepo(db *sqlx.DB) *CatalogRepo { return &CatalogRepo{db: db} }

func (r *CatalogRepo) references(ctx context.Context, query string) ([]domain.Reference, error) {
	rows := []domain.Reference{}
	err := r.db.SelectContext(ctx, &rows, query)
	return rows, err
}

func (r *CatalogRepo) IssueTypes(ctx context.Context) ([]domain.Reference, error) {
	return r.references(ctx, "SELECT id, name FROM IssueTypes ORDER BY `key`")
}
func (r *CatalogRepo) Priorities(ctx context.Context) ([]domain.Reference, error) {
	return r.references(ctx, "SELECT id, name FROM Priorities ORDER BY `key`")
}
func (r *CatalogRepo) Users(ctx context.Context) ([]domain.Reference, error) {
	return r.references(ctx, "SELECT id, name FROM Users ORDER BY name, id")
}
func (r *CatalogRepo) Roles(ctx context.Context) ([]domain.Reference, error) {
	return r.references(ctx, "SELECT id, name FROM Roles ORDER BY `key`")
}
func (r *CatalogRepo) Sprints(ctx context.Context) ([]domain.Reference, error) {
	return r.references(ctx, "SELECT id, COALESCE(NULLIF(name,''), id) AS name FROM Sprints ORDER BY `start` DESC, id")
}
