---
id: "action.export-data"
title: "Export Backup"
category: "Data and updates"
help: true
location: "{{path:backup}}"
---
# Export Backup

Download the existing workout backup. Groups and goals have their own separate backup. Keep a copy before clearing browser storage.

Exercise backups include effective training-discipline IDs, role selections and the catalogue definitions/version. Supplied defaults are resolved into the exported copy; creating a backup does not change your exercise records.

## How to find it

{{steps:backup}} The web app downloads JSON. Workout Local opens the share sheet. There is no date-filtered CSV export.

In a spreadsheet tool that reads JSON, expand sessions, exercises and sets. Filter sessions by started_at for your dates and sets by completed for logged sets.

## Keep a copy of exercise collections

Open {{path:backup}}. Save the Workout JSON file. It includes your personal exercise collections. You can stop here once you have saved the file.
