// Custom entry point. Background tasks must be defined at module scope before
// anything else runs, because the OS can start the app headless (with no UI)
// just to deliver a geofence event (DESIGN.md §8.2).
import './src/geofence/task';
import 'expo-router/entry';
