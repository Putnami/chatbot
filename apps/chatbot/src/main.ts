import "./server/env";
import { api, application, http, logger } from "@putnami/application";
import { storagePlugin, storageServer } from "@putnami/storage";
import { react } from "@putnami/web";
import { databaseMigrations } from "./server/migrations";
import { sessionGate } from "./server/session-gate";

export const app = () =>
  application()
    .use(logger())
    .use(http().use(sessionGate))
    .use(databaseMigrations())
    .use(storagePlugin())
    .use(storageServer())
    .use(api({ prefix: "/api" }))
    .use(react());
