# ITS Operations

A shared job tracker for low voltage and network technicians. It installs to a phone's home screen, works with no service, and syncs through Supabase once someone signs in.

This repository holds only the app. Jobs, hours and photos are in the database and need a login. **Never add backups, client files or passwords here.**

- `index.html`: the app
- `cloud.js`: signing in, saving on the device, and syncing
- `database.sql`: the database tables and access rules
- `server/`: the payroll report, its database tables and its schedule
- `sw.js`: keeps the app on the device. Change the version in it with every update.
