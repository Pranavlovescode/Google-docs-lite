# Prisma Migration Guide

The project has been migrated from raw SQL queries with `pg` to Prisma ORM.

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Generate Prisma Client**
   ```bash
   npm run prisma:generate
   ```

3. **Run migrations**
   ```bash
   npm run prisma:migrate
   ```
   This will create the database schema based on `prisma/schema.prisma`.

   For production:
   ```bash
   npm run prisma:migrate:deploy
   ```

## Key Changes

### Database Configuration
- **Old**: `backend/src/config/db.ts` used `pg.Pool`
- **New**: Uses `PrismaClient` from `@prisma/client`

### Services Updated
All services now use Prisma Client instead of raw SQL:
- `AuthService` - User registration/login
- `DocumentService` - Document CRUD operations
- `PermissionService` - Role-based access control
- `VersionService` - Document version history
- `CommentService` - Comments and mentions
- `YDocManager` - Yjs document loading from snapshots

### Benefits
- **Type Safety**: Full TypeScript type inference
- **Query Builder**: More readable and maintainable queries
- **Relations**: Automatic handling of relationships
- **Transactions**: Built-in transaction support
- **Migrations**: Version-controlled schema changes

## Migration from Existing Database

If you have an existing database with the old schema:

1. **Generate Prisma Client**
   ```bash
   npm run prisma:generate
   ```

2. **Create initial migration from existing schema**
   ```bash
   npm run prisma:migrate dev --name init --create-only
   ```

3. **Review the migration file** in `prisma/migrations/`

4. **Apply the migration**
   ```bash
   npm run prisma:migrate dev
   ```

## Prisma Studio

View and edit your database with Prisma Studio:
```bash
npm run prisma:studio
```

## Schema Changes

To modify the database schema:

1. Edit `prisma/schema.prisma`
2. Create a migration:
   ```bash
   npm run prisma:migrate dev --name your_migration_name
   ```
3. The migration will be applied automatically in development
