-- Bootstrap new installations only. A configured installation owns its catalog and grants.
START TRANSACTION;
SET @fresh = NOT EXISTS (SELECT 1 FROM Roles)
         AND NOT EXISTS (SELECT 1 FROM Statuses)
         AND NOT EXISTS (SELECT 1 FROM IssueTypes)
         AND NOT EXISTS (SELECT 1 FROM Priorities);
INSERT INTO Roles (id, name) SELECT 'member','Member' WHERE @fresh;
INSERT INTO Roles (id, name) SELECT 'qa','QA' WHERE @fresh;
INSERT INTO Roles (id, name) SELECT 'admin','Admin' WHERE @fresh;
INSERT INTO RolesPermissions (role, permission)
SELECT r.`key`, p.permission FROM Roles r CROSS JOIN (
  SELECT 'VIEW_ISSUE' AS permission UNION ALL SELECT 'CREATE_ISSUE' UNION ALL SELECT 'EDIT_ISSUE'
) p WHERE @fresh;
INSERT INTO RolesPermissions (role, permission)
SELECT r.`key`, p.permission FROM Roles r CROSS JOIN (
  SELECT 'DELETE_ISSUE' AS permission UNION ALL SELECT 'MANAGE_ROLES' UNION ALL
  SELECT 'CONFIGURE_LIFECYCLE' UNION ALL SELECT 'MANAGE_SPRINTS'
) p WHERE @fresh AND r.id='admin';
INSERT INTO IssueTypes (id, name) SELECT 'bug','Bug' WHERE @fresh;
INSERT INTO IssueTypes (id, name) SELECT 'feature','Feature' WHERE @fresh;
INSERT INTO IssueTypes (id, name) SELECT 'task','Task' WHERE @fresh;
INSERT INTO Priorities (id, name) SELECT 'low','Low' WHERE @fresh;
INSERT INTO Priorities (id, name) SELECT 'medium','Medium' WHERE @fresh;
INSERT INTO Priorities (id, name) SELECT 'high','High' WHERE @fresh;
INSERT INTO Statuses (id, name) SELECT 'open','Open' WHERE @fresh;
INSERT INTO Statuses (id, name) SELECT 'done','Done' WHERE @fresh;
INSERT INTO TransitionRules (`from`, `to`, allowAuthor)
SELECT s.`key`, t.`key`, TRUE FROM Statuses s, Statuses t
WHERE @fresh AND s.id='open' AND t.id='done';
INSERT INTO TransitionRules_Roles (TransitionRulekey, Rolekey)
SELECT tr.`key`, r.`key` FROM TransitionRules tr, Roles r WHERE @fresh AND r.id='qa';
COMMIT;
