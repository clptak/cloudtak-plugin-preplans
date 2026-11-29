# cloudtak-plugin-preplans

A CloudTAK plugin that copies a preplan into a mission. The copy is made of fresh map objects, so loading the same preplan into many incidents never links those incidents' objects together.

## How it works

- **Library:** preplans are `.geojson` files attached to any DataSync whose name starts with `Preplan Library`. The library mission's TAK groups decide who can see which preplans.
- **Load:** the plugin downloads the file and gives every feature a new UID. Multi-geometries are split. From plain GeoJSON, `name` becomes the callsign, `description` becomes the remarks, and simplestyle styling carries over. TAK Server would drop any other property, so each one is added to the remarks as a `key: value` line. The objects are submitted through `PUT /api/marti/missions/:guid/cot`, which confirms that every object reached the mission. They're then filed under a `Preplan - <name>` folder.
- **Where to use it:**
  - **Menu → Preplans** loads into the active mission.
  - Other plugins can call `window.__cloudtakPreplans`. Incident Manager's Create Mission uses it (`list()`, `load({ name, filename, hash, missionGuid, missionToken? })`).

## Setting up a library

1. Create a DataSync named `Preplan Library` (or `Preplan Library - SAR`, etc.). Put it in the groups that should load preplans and give it a read-only default role.
2. Upload preplan files to it from the DataSync's Files tab. The file name, without `.geojson`, is the preplan's name.
3. To make a preplan from an old mission, export that mission as GeoJSON (`GET /api/marti/missions/:guid/archive?format=geojson`), trim it, rename it and upload it.

## Install

**Runtime bundle** (CloudTAK 14.2+, including the iOS and Android apps): build it with a CloudTAK checkout whose `app` dependencies are installed, then upload `dist/bundle/preplans-<version>.tar.gz` on the admin **Plugins** page and turn on **Enabled**.

```bash
npm run bundle
```

**Build-time plugin:** symlink or copy it to `app/plugins/preplans` in CloudTAK, or add it to `WEB_PLUGINS`. Don't also load the bundle on that web build; it would register twice.

```bash
npm test   # converter tests (node --test)
```
