#!/bin/bash
# Migration packaging for migrate-deploy.sh. Not edited: config is in .deploy.env. Sourced from the folder that contains `prisma/`
# (the project root, or packages/db in a monorepo); not run directly.
#
# Produces .next/migrate-bundle: everything needed to run `prisma migrate deploy` on a machine with
# no source checkout (schema, migrations, config, package.json).

source scripts/_common.sh

# Config from scripts/.deploy.env: DB_NAME (required, the migration folder name, eg "training-db"), and
# PRISMA_DIR, the folder that CONTAINS `prisma/` relative to the folder that contains scripts/ ("." for a
# standard project and for packages/db in a monorepo).
: "${PRISMA_DIR:=.}"

MIGRATE_BUNDLE=".next/migrate-bundle"

validate_config() {
    [[ "$DB_NAME" =~ ^[A-Za-z0-9._-]+$ ]] || fail "DB_NAME is not set (or has odd characters) in $ENV_FILE (see $ENV_FILE.example)"
}

# A missing schema is an error rather than a silent "no db", so a typo can't quietly skip migrations.
has_prisma() {
    [ -f "$PRISMA_DIR/prisma/schema.prisma" ] ||
        fail "$PRISMA_DIR/prisma/schema.prisma does not exist. Fix PRISMA_DIR in $ENV_FILE."
}

build_migrate_bundle() {
    has_prisma

    echo "Packaging Prisma migrations..."
    rm -rf "$MIGRATE_BUNDLE"
    mkdir -p "$MIGRATE_BUNDLE/prisma"
    cp "$PRISMA_DIR/prisma/schema.prisma" "$MIGRATE_BUNDLE/prisma/schema.prisma"
    [ -d "$PRISMA_DIR/prisma/migrations" ] || fail "$PRISMA_DIR/prisma/migrations does not exist - nothing to deploy."
    cp -r "$PRISMA_DIR/prisma/migrations" "$MIGRATE_BUNDLE/prisma/migrations"

    # Deploy-only config. A repo's prisma.config.ts may need SHADOW_DATABASE_URL or a seed
    # runner, which are `migrate dev` concerns - `migrate deploy` needs neither.
    cat > "$MIGRATE_BUNDLE/prisma.config.ts" <<'EOF'
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "./prisma/schema.prisma",
  migrations: {
    path: "./prisma/migrations",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
EOF

    # Pin to the same prisma/dotenv versions the app was built and tested with. Walks up from
    # PRISMA_DIR so it works whether deps are local or hoisted to a monorepo root.
    node -e '
        const fs = require("fs");
        const path = require("path");
        const version = (name) => {
            for (let dir = path.resolve(process.argv[1]); ; dir = path.dirname(dir)) {
                const file = path.join(dir, "node_modules", name, "package.json");
                if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8")).version;
                if (dir === path.dirname(dir)) return null;
            }
        };
        const prisma = version("prisma");
        if (!prisma) { console.error("prisma is not installed - run npm install"); process.exit(1); }
        const pkg = {
            name: process.argv[2],
            private: true,
            scripts: { migrate: "prisma migrate deploy", status: "prisma migrate status" },
            dependencies: { prisma, dotenv: version("dotenv") ?? "latest" },
        };
        process.stdout.write(JSON.stringify(pkg, null, 2) + "\n");
    ' "$PRISMA_DIR" "$DB_NAME" > "$MIGRATE_BUNDLE/package.json"
}
