export class App {
  static page = {
    checkMock(args) {
      return args && !Object.keys(args).length
        ? { ok: true }
        : { ok: false, reason: 'No arguments accepted.' }
    },
    simulate(args) {
      const check = this.checkMock(args)
      if (!check.ok) return check
      return { ok: true, simulation: true, deleted: 0, message: 'No record was changed.' }
    },
  }
}
