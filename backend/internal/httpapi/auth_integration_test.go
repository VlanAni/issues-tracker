package httpapi_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
	"golang.org/x/crypto/bcrypt"

	"github.com/maket12/issues-tracker/backend/internal/httpapi"
	"github.com/maket12/issues-tracker/backend/internal/repository"
	"github.com/maket12/issues-tracker/backend/internal/service"
)

func TestAuthCookieAndBearerShareLogout(t *testing.T) {
	e := newEnv(t)
	auth := service.NewAuthService(repository.NewUserRepo(e.admin), repository.NewRoleRepo(e.admin), service.BcryptHasher{Cost: bcrypt.MinCost})
	router := httpapi.NewRouter(nil, httpapi.AuthenticateRequests(auth), httpapi.WithAuth(auth))
	call := func(method, path, body string, cookie *http.Cookie, bearer string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, "/api/auth/"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		if cookie != nil {
			req.AddCookie(cookie)
		}
		if bearer != "" {
			req.Header.Set("Authorization", "Bearer "+bearer)
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		return w
	}

	const credentials = `{"email":"sam@example.com","password":"testpass123"}`
	registered := call("POST", "register", `{"name":"Sam","email":"sam@example.com","password":"testpass123"}`, nil, "")
	require.Equal(t, http.StatusCreated, registered.Code, registered.Body.String())

	login := func() *http.Cookie {
		w := call("POST", "login", credentials, nil, "")
		require.Equal(t, http.StatusOK, w.Code, w.Body.String())
		var response struct {
			Token string
			User  json.RawMessage
		}
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &response))
		require.NotEmpty(t, response.Token)
		require.JSONEq(t, registered.Body.String(), string(response.User))
		cookies := w.Result().Cookies()
		require.Len(t, cookies, 1)
		cookie := cookies[0]
		require.Equal(t, "session_id", cookie.Name)
		require.Equal(t, response.Token, cookie.Value)
		require.Equal(t, "/", cookie.Path)
		require.True(t, cookie.HttpOnly)
		require.Equal(t, http.SameSiteLaxMode, cookie.SameSite)
		return cookie
	}
	first, second := login(), login()
	require.NotEqual(t, first.Value, second.Value)
	for _, w := range []*httptest.ResponseRecorder{call("GET", "me", "", first, ""), call("GET", "me", "", nil, second.Value)} {
		require.Equal(t, http.StatusOK, w.Code)
		require.JSONEq(t, registered.Body.String(), w.Body.String())
	}

	logout := call("POST", "logout", "", first, "")
	require.Equal(t, http.StatusOK, logout.Code)
	require.JSONEq(t, `{"loggedOut":true}`, logout.Body.String())
	expired := logout.Result().Cookies()
	require.Len(t, expired, 1)
	require.Equal(t, first.Name, expired[0].Name)
	require.Less(t, expired[0].MaxAge, 0)
	require.Equal(t, http.StatusUnauthorized, call("GET", "me", "", first, "").Code)
	require.Equal(t, http.StatusUnauthorized, call("GET", "me", "", nil, second.Value).Code)
}
