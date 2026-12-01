package httpapi_test

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

	"github.com/maket12/issues-tracker/backend/internal/domain"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestFrontendReadsAndFullCard(t *testing.T) {
	e := newEnv(t)
	for _, path := range []string{"/issue-types", "/priorities", "/users", "/roles", "/sprints", "/lifecycle", "/sprints/missing"} {
		code, _ := e.do(t, "GET", "/api"+path, "", nil)
		assert.Equal(t, 401, code, path)
	}
	code, raw := e.do(t, "GET", "/api/users", "alice", nil)
	require.Equal(t, 200, code)
	var refs []map[string]any
	require.NoError(t, json.Unmarshal(raw, &refs))
	require.NotEmpty(t, refs)
	assert.Len(t, refs[0], 2)
	assert.Contains(t, refs[0], "name")
	assert.Contains(t, refs[0], "id")

	body := fillBody()
	body["name"] = "First"
	code, raw = e.createIssue(t, "alice", body)
	require.Equal(t, 201, code, string(raw))
	card := decodeIssue(t, raw)
	require.Equal(t, "bob", card.Assignee.ID)
	require.Equal(t, "high", card.Priority.ID)
	body["name"] = "Second"
	code, _ = e.createIssue(t, "alice", body)
	require.Equal(t, 201, code)
	body["dueDate"] = "2001-01-01"
	code, _ = e.createIssue(t, "alice", body)
	require.Equal(t, 422, code)
	require.Equal(t, 2, e.issueCount(t))
	path := "/api/board?assigneeId=bob&attribute=name&direction=desc"
	code, raw = e.do(t, "GET", path, "bob", nil)
	require.Equal(t, 200, code)
	var board struct {
		Columns map[string][]issueResp `json:"columns"`
	}
	require.NoError(t, json.Unmarshal(raw, &board))
	require.Len(t, board.Columns["Open"], 2)
	assert.Equal(t, "Second", board.Columns["Open"][0].Name)
	code, raw = e.do(t, "GET", path, "carol", nil)
	require.Equal(t, 200, code)
	assert.JSONEq(t, `{"columns":{}}`, string(raw))
}

func TestFrontendCanRevokeTransitionRoles(t *testing.T) {
	e := newEnv(t)
	card := e.newIssue(t)
	assignQA(t, e, card.ID)
	e.allowTransition(t, "open", "done", "qa", false)
	pending, err := e.repo.FindByID(context.Background(), card.ID)
	require.NoError(t, err)
	pending.Status = &domain.Status{ID: "done"}
	path := "/api/transitions/open/done"
	code, _ := e.do(t, "PUT", path, "alice", map[string]any{"roleIds": []string{}, "allowAuthor": true})
	require.Equal(t, 403, code)
	code, raw := e.do(t, "PUT", path, "dana", map[string]any{"roleIds": []string{}, "allowAuthor": true})
	require.Equal(t, 200, code, string(raw))
	_, err = e.repo.SaveStatus(context.Background(), pending, "quinn")
	require.ErrorIs(t, err, domain.ErrConflict, "revoked since the earlier rule check")
	code, _ = e.changeStatus(t, "quinn", card.ID, "done")
	require.Equal(t, 403, code)
	code, _ = e.do(t, "POST", "/api/issues/"+card.ID+"/status", "alice", map[string]string{"statusId": "done", "version": "stale"})
	require.Equal(t, http.StatusConflict, code)
	code, _ = e.changeStatus(t, "alice", card.ID, "done")
	require.Equal(t, 200, code)
}
