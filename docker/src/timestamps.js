// @ts-check
// Prefix every console line, ours and Bolt's, with an ISO 8601 UTC timestamp.
// Import this before anything that logs.

for (const level of /** @type {const} */ (['debug', 'info', 'log', 'warn', 'error'])) {
  const write = console[level].bind(console)
  console[level] = (first, ...rest) => {
    const time = new Date().toISOString()
    if (typeof first === 'string') write(`${time} ${first}`, ...rest)
    else write(time, first, ...rest)
  }
}
