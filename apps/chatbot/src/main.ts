import "./server/env";
import { api, application, http, logger } from "@putnami/application";
import { storagePlugin } from "@putnami/storage";
import { react } from "@putnami/web";
import { databaseMigrations } from "./server/migrations";
import { sessionGate } from "./server/session-gate";

export const app = () =>
  application()
    .use(logger())
    .use(http().use(sessionGate))
    .use(databaseMigrations())
    .use(storagePlugin())
    .use(api({ prefix: "/api" }))
    .use(react());
