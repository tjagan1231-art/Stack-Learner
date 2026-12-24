export const example = (name, expr, expected) => ({ name, expr, expected, hidden: false })
export const hidden = (name, expr, expected, note) => ({ name, expr, expected, hidden: true, note })

export const errorName = `def error_name(call):
    try:
        call()
    except Exception as exc:
        return type(exc).__name__
    return None`

// Keep the executable misconception next to the rule it changes. Debug labs start with that code.
export function extension({ bug, debug, signature, solution, starter, ...spec }) {
  const { from, to, ...feedback } = bug
  if (!from || from === to || solution.split(from).length !== 2) throw new Error(`${spec.id}: ambiguous Python bug edit`)
  const code = solution.replace(from, () => to)
  return {
    ...spec,
    extension: true,
    signature,
    starter: debug ? `${code}\n` : starter || `${signature}\n    pass\n`,
    solution,
    mistakes: [{ ...feedback, code }],
  }
}
