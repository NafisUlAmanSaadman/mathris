import {
  EQUATION_TOPICS_BY_MODE,
  GAME_TUNING,
  type Category,
  type Difficulty,
  type EquationTopic,
} from '../constants/config';

export type { EquationTopic } from '../constants/config';

export interface Equation {
  display: string;
  answer: string;
  category: Category;
  topic: EquationTopic;
  difficulty: Difficulty;
  hints: string[];
}

function rand(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function choose<T>(items: readonly T[]): T {
  return items[rand(0, items.length - 1)];
}

function makeAddition(category: Category, difficulty: Difficulty): Equation {
  const range = GAME_TUNING.arithmetic[difficulty];
  const a = rand(range.addMin, range.addMax);
  const bMax = Math.min(range.addMax, range.sumMax - a);
  const b = rand(range.addMin, Math.max(range.addMin, bMax));
  return {
    category, difficulty, topic: 'addition',
    display: `${a} + ${b} = ?`, answer: String(a + b),
    hints: [`Start with ${a}`, `Add ${b}`, `Answer: ${a + b}`],
  };
}

function makeSubtraction(category: Category, difficulty: Difficulty): Equation {
  const range = GAME_TUNING.arithmetic[difficulty];
  const b = rand(range.addMin, range.addMax);
  const diffMax = Math.min(range.addMax, range.sumMax - b);
  const difference = rand(range.addMin, Math.max(range.addMin, diffMax));
  const a = b + difference;
  return {
    category, difficulty, topic: 'subtraction',
    display: `${a} − ${b} = ?`, answer: String(difference),
    hints: [`Start with ${a}`, `Subtract ${b}`, `${a} − ${b} = ${difference}`],
  };
}

function makeMultiplication(category: Category, difficulty: Difficulty): Equation {
  const range = GAME_TUNING.arithmetic[difficulty];
  const a = rand(range.factorMin, range.factorMax);
  const b = rand(range.factorMin, range.factorMax);
  const answer = a * b;
  return {
    category, difficulty, topic: 'multiplication',
    display: `${a} × ${b} = ?`, answer: String(answer),
    hints: [`Think of ${a} groups of ${b}`, `${a} × ${b} = ${answer}`],
  };
}

function makeDivision(category: Category, difficulty: Difficulty): Equation {
  const range = GAME_TUNING.arithmetic[difficulty];
  const divisor = rand(range.divisionMin, range.divisionMax);
  const quotient = rand(range.divisionMin, range.divisionMax);
  const dividend = divisor * quotient;
  return {
    category, difficulty, topic: 'division',
    display: `${dividend} ÷ ${divisor} = ?`, answer: String(quotient),
    hints: [`How many times does ${divisor} go into ${dividend}?`, `${divisor} × ${quotient} = ${dividend}`, `Answer: ${quotient}`],
  };
}

function makeOneStepAlgebra(category: Category, difficulty: Difficulty): Equation {
  const range = GAME_TUNING.algebra.oneStep;
  const form = rand(0, 2);
  const b = rand(range.constantMin, range.constantMax);
  let a = rand(range.solutionMin, range.solutionMax);
  let display: string;
  let answer: string;
  let hint: string;

  if (form === 0) {
    const result = a + b;
    display = `X + ${b} = ${result}`;
    answer = `X=${a}`;
    hint = `Subtract ${b} from both sides`;
  } else if (form === 1) {
    a = rand(Math.max(b, range.solutionMin), range.solutionMax);
    const result = a - b;
    display = `X − ${b} = ${result}`;
    answer = `X=${a}`;
    hint = `Add ${b} to both sides`;
  } else {
    const coefficient = rand(range.coefficientMin, range.coefficientMax);
    const result = coefficient * a;
    display = `${coefficient}X = ${result}`;
    answer = `X=${a}`;
    hint = `Divide both sides by ${coefficient}`;
  }
  return {
    category, difficulty, topic: 'algebra-one-step', display, answer,
    hints: [display, hint, `Answer: ${answer}`],
  };
}

function makeTwoStepAlgebra(category: Category, difficulty: Difficulty): Equation {
  const range = GAME_TUNING.algebra.twoStep;
  const coefficient = rand(range.coefficientMin, range.coefficientMax);
  const constant = rand(range.constantMin, range.constantMax);
  const solution = rand(range.solutionMin, range.solutionMax);
  const result = coefficient * solution + constant;
  const display = `${coefficient}X + ${constant} = ${result}`;
  return {
    category, difficulty, topic: 'algebra-two-step', display, answer: `X=${solution}`,
    hints: [display, `Subtract ${constant} to get ${coefficient}X = ${result - constant}`, `Divide by ${coefficient}: X = ${solution}`],
  };
}

function makeRationalAlgebra(category: Category, difficulty: Difficulty): Equation {
  const range = GAME_TUNING.algebra.rational;
  const divisor = rand(range.divisorMin, range.divisorMax);
  const solution = rand(range.solutionMin, range.solutionMax);
  const numerator = divisor * solution;
  const display = `${numerator} ÷ X = ${divisor}`;
  return {
    category, difficulty, topic: 'algebra-rational', display, answer: `X=${solution}`,
    hints: [display, `Multiply both sides by X: ${numerator} = ${divisor}X`, `Divide by ${divisor}: X = ${solution}`],
  };
}

function makeSystem(category: Category, difficulty: Difficulty, decimal: boolean): Equation {
  const range = GAME_TUNING.systems[difficulty];
  const x = rand(1, range.solutionMax);
  const y = rand(1, range.solutionMax);
  let a: number, b: number, d: number, e: number;
  do {
    if (decimal) {
      const decimalRange = GAME_TUNING.systems.hard;
      a = rand(1, decimalRange.decimalCoefficientMaxHalfSteps) / 2;
      b = rand(1, decimalRange.coefficientMax);
      d = rand(1, decimalRange.coefficientMax);
      e = rand(1, decimalRange.coefficientMax);
    } else {
      a = rand(1, range.coefficientMax);
      b = rand(1, range.coefficientMax);
      d = rand(1, range.coefficientMax);
      e = rand(1, range.coefficientMax);
    }
  } while (Math.abs(a * e - b * d) < Number.EPSILON);

  const c = a * x + b * y;
  const f = d * x + e * y;
  const format = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(1);
  const first = `${format(a)}X + ${format(b)}Y = ${format(c)}`;
  const second = `${format(d)}X + ${format(e)}Y = ${format(f)}`;
  const topic = decimal ? 'systems-decimal' : 'systems-integer';
  return {
    category, difficulty, topic,
    display: `${first}\n${second}`,
    answer: `X=${x},Y=${y}`,
    hints: [`Equation 1: ${first}`, `Equation 2: ${second}`, `Solve the system to find X and Y`, `Answer: X=${x}, Y=${y}`],
  };
}

function generateForTopic(category: Category, difficulty: Difficulty, topic: EquationTopic): Equation {
  switch (topic) {
    case 'addition': return makeAddition(category, difficulty);
    case 'subtraction': return makeSubtraction(category, difficulty);
    case 'multiplication': return makeMultiplication(category, difficulty);
    case 'division': return makeDivision(category, difficulty);
    case 'mixed': return generateForTopic(category, difficulty, choose(['addition', 'subtraction', 'multiplication', 'division']));
    case 'algebra-one-step': return makeOneStepAlgebra(category, difficulty);
    case 'algebra-two-step': return makeTwoStepAlgebra(category, difficulty);
    case 'algebra-rational': return makeRationalAlgebra(category, difficulty);
    case 'systems-integer': return makeSystem(category, difficulty, false);
    case 'systems-decimal': return makeSystem(category, difficulty, true);
  }
}

/** Pure-by-input equation selection: category, difficulty, and optional topic. */
export function generateEquation(
  category: Category,
  difficulty: Difficulty,
  topic?: EquationTopic,
): Equation {
  const available = EQUATION_TOPICS_BY_MODE[category][difficulty];
  const selectedTopic = topic && available.includes(topic)
    ? topic
    : choose(available);
  return generateForTopic(category, difficulty, selectedTopic);
}

/**
 * Validate numeric and variable answers such as "42", "X=5", or "X=2,Y=1".
 */
export function validateAnswer(equation: Equation, input: string): boolean {
  const clean = input.trim().replace(/\s/g, '').toUpperCase();
  const expected = equation.answer.trim().replace(/\s/g, '').toUpperCase();
  if (!expected.includes('=')) return clean === expected;

  const parseMap = (value: string): Record<string, string> | null => {
    const map: Record<string, string> = {};
    for (const part of value.split(',')) {
      const separator = part.indexOf('=');
      if (separator <= 0 || separator !== part.lastIndexOf('=') || separator === part.length - 1) return null;
      const key = part.slice(0, separator).trim();
      const answer = part.slice(separator + 1).trim();
      if (!key || !answer || Object.prototype.hasOwnProperty.call(map, key)) return null;
      map[key] = answer;
    }
    return map;
  };

  const expectedMap = parseMap(expected);
  const inputMap = parseMap(clean);
  if (!expectedMap || !inputMap) return false;
  const expectedKeys = Object.keys(expectedMap);
  const inputKeys = Object.keys(inputMap);
  return expectedKeys.length === inputKeys.length && expectedKeys.every(key => expectedMap[key] === inputMap[key]);
}
