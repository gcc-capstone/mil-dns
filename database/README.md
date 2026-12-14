# F-DNS Database

The F-DNS project uses PostgreSQL as its relational database.

## Installation (Linux/WSL)

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo service postgresql start
```

## Database Initialization

Access PostgreSQL as an administrator:

```bash
sudo -u postgres psql
```

Create a local development user and database:

```sql
CREATE USER fdns WITH PASSWORD 'development';
CREATE DATABASE fdns OWNER fdns;
\q
```

From the root of the project repository, initialize the database schema:

```bash
psql -h localhost -U fdns -d fdns \
    -v ON_ERROR_STOP=1 --single-transaction \
    -f database/schema.sql
```

## Connecting to the Database

```bash
psql -h localhost -U fdns -d fdns
```

## Development Configuration

| Property | Value |
|---|---|
| Host | localhost |
| Port | 5432 |
| Database | fdns |
| Username | fdns |
| Development password | development |

These credentials are intended for local development only.

## Useful PostgreSQL Commands

| Command | Description |
|---|---|
| `\dt` | List tables |
| `\d device` | Describe the device table |
| `\dT+` | List custom data types |
| `\q` | Exit PostgreSQL |

## Schema Management

The `schema.sql` file defines the database structure. Changing this file does not automatically modify an existing database. Existing databases must be updated using SQL migration statements.

Do not commit actual database storage files, production credentials, or sensitive records to Git.
## Upgrading from separate user and engineer tables

Fresh installations use the updated schema and seed files. For an existing
database with a `network_engineer` table, back up the database and stop the
old API before running this once from the repository root.

```bash
psql -h localhost -U fdns -d fdns -v ON_ERROR_STOP=1 \
    -f database/migrations/001_unify_users.sql
```

The migration keeps user IDs, assigns engineers new user IDs, and remaps ticket
assignments in one transaction. A duplicate non-null DoD ID across the two
tables aborts the migration. Review conflicting records before retrying.
Start the updated API after the migration succeeds.

The user type defaults to `soldier`. A generated constant on tickets and a
composite foreign key restrict ticket assignments to `s6`. Clear or reassign
all tickets (including resolved ones) before changing an engineer to a soldier.
Device assignments accept both roles.

Run the role checks on a disposable seeded database with
`psql -h localhost -U fdns -d fdns -v ON_ERROR_STOP=1 -f database/test_user_roles.sql`.
