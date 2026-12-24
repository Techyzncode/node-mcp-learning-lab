// Evaluate a tiny arithmetic language, not arbitrary JavaScript.
// No eval, Function, VM, shell, filesystem, or network access.
const functions = Object.freeze({
  abs: Math.abs, ceil: Math.ceil, floor: Math.floor, round: Math.round,
  max: Math.max, min: Math.min, pow: Math.pow, sqrt: Math.sqrt
});

export function executeExpression(code) {
  if (typeof code !== "string" || !code.trim() || code.length > 2000) {
    throw new Error("Expression must contain 1-2000 characters.");
  }

  // Tokenize while rejecting every character outside the grammar.
  const tokens = [];
  const tokenPattern = /\s*(?:(\d+(?:\.\d*)?|\.\d+)|(Math\.[a-z]+)|([+*/%(),-]))/y;
  while (tokenPattern.lastIndex < code.trimEnd().length) {
    const match = tokenPattern.exec(code);
    if (!match) throw new Error("Unsupported token.");
    tokens.push(match[1] ?? match[2] ?? match[3]);
    if (tokens.length > 256) throw new Error("Too many tokens.");
  }
  let index = 0;
  const peek = () => tokens[index];
  const consume = () => tokens[index++];
  const expect = value => {
    if (consume() !== value) throw new Error(`Expected '${value}'.`);
  };
  // Operator precedence: primary/unary, multiplication, addition.
  function primary(depth) {
    if (depth > 32) throw new Error("Expression nesting is too deep.");
    const token = consume();
    if (token === "+" || token === "-") {
      const value = primary(depth + 1);
      return token === "-" ? -value : value;
    }
    if (token === "(") {
      const value = sum(depth + 1);
      expect(")");
      return value;
    }
    if (token?.startsWith("Math.")) {
      const name = token.slice(5);
      if (!Object.hasOwn(functions, name)) throw new Error("Unknown Math function.");
      expect("(");
      const args = [sum(depth + 1)];
      while (peek() === ",") { consume(); args.push(sum(depth + 1)); }
      expect(")");
      const arity = name === "pow" ? 2 : ["min", "max"].includes(name) ? null : 1;
      if (arity !== null && args.length !== arity) throw new Error("Wrong argument count.");
      return functions[name](...args);
    }
    if (token && /^(?:\d|\.\d)/.test(token)) return Number(token);
    throw new Error("Expected a number, Math function, or parenthesized expression.");
  }
  function product(depth) {
    let value = primary(depth);
    while (["*", "/", "%"].includes(peek())) {
      const operator = consume(), right = primary(depth);
      value = operator === "*" ? value * right : operator === "/" ? value / right : value % right;
    }
    return value;
  }
  function sum(depth) {
    let value = product(depth);
    while (["+", "-"].includes(peek())) {
      const operator = consume(), right = product(depth);
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }
  const result = sum(0);
  if (index !== tokens.length || !Number.isFinite(result)) {
    throw new Error("Expression must return a finite number.");
  }
  return result;
}
