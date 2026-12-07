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