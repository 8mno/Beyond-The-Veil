// Types only: nothing here reaches the built game.
// build.py puts the engine files in one scope, where each one sees the others' globals.
declare var World: any;
declare var Core: any;
declare var Story: any;
declare var Integrity: any;

// Small things the server hangs on Node's own objects.
declare module "http" {
  interface IncomingMessage { secretHash?: string }
  interface Server { players?: any }
}
