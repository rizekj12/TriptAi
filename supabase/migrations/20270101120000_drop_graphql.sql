-- Turn off Supabase's GraphQL API (issue #154).
--
-- The app only reads and writes through the REST API (supabase-js `.from()`), the server and
-- RPC; nothing calls /graphql/v1 and no database object depends on pg_graphql.
-- 20261212120000_security_advisor_fixes.sql already took GraphQL away from browser roles, but
-- the security advisor still flagged every table the signed-in role can SELECT as "visible in
-- the GraphQL schema" (lint 0027). With the extension gone, there is no GraphQL schema to see.
--
-- To turn it back on later: create extension pg_graphql with schema graphql;
drop extension if exists pg_graphql;
