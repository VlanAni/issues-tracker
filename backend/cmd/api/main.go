package main

import (
	"log"
	"net/http"
	"os"
	"time"

	"github.com/go-sql-driver/mysql"
	"github.com/jmoiron/sqlx"

	"github.com/maket12/issues-tracker/backend/internal/httpapi"
	"github.com/maket12/issues-tracker/backend/internal/repository"
	"github.com/maket12/issues-tracker/backend/internal/service"
)

func main() {
	cfg := mysql.NewConfig()
	cfg.Net, cfg.Addr = "tcp", os.Getenv("DB_ADDR")
	if cfg.Addr == "" {
		cfg.Addr = "127.0.0.1:3306"
	}
	cfg.User, cfg.Passwd, cfg.DBName = os.Getenv("APP_USER"), os.Getenv("APP_PASSWORD"), os.Getenv("MYSQL_DATABASE")
	if cfg.User == "" || cfg.Passwd == "" || cfg.DBName == "" {
		log.Fatal("APP_USER, APP_PASSWORD and MYSQL_DATABASE are required")
	}
	cfg.ParseTime = true
	cfg.Timeout = 5 * time.Second
	cfg.ReadTimeout, cfg.WriteTimeout = 15*time.Second, 15*time.Second
	db, err := sqlx.Open("mysql", cfg.FormatDSN())
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	users, roles := repository.NewUserRepo(db), repository.NewRoleRepo(db)
	sessions := repository.NewSessionRepo()
	issues, sprints := repository.NewIssueRepo(db), repository.NewSprintRepo(db)
	graph := repository.NewLifecycleRepo(db)
	router := httpapi.NewRouter(service.NewIssueService(issues, sprints, graph),
		httpapi.SessionAuthenticator(sessions, users),
		httpapi.WithAuth(service.NewAuthService(users, roles, service.BcryptHasher{}, sessions)),
		httpapi.WithRoles(service.NewRoleService(roles, users)),
		httpapi.WithLifecycle(service.NewLifecycleService(graph, repository.NewStatusRepo(db), roles)),
		httpapi.WithSprints(service.NewSprintService(sprints, issues)),
		httpapi.WithBoard(service.NewBoardService(issues)),
		httpapi.WithCatalog(repository.NewCatalogRepo(db), graph, sprints))
	addr := os.Getenv("HTTP_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	server := &http.Server{Addr: addr, Handler: router, ReadHeaderTimeout: 5 * time.Second}
	log.Printf("listening on %s", addr)
	log.Fatal(server.ListenAndServe())
}
