/**
 * Comprehensive validation of all questions in the library
 */

const fs = require('fs');
const path = require('path');

const questionsP1P2Path = path.join(__dirname, '../data/questions-p1-p2.json');
const questionsP3P4Path = path.join(__dirname, '../data/questions-p3-p4.json');
const questionsP5P6Path = path.join(__dirname, '../data/questions-p5-p6.json');
const questionsChallengingPath = path.join(__dirname, '../data/questions-challenging.json');
const questionsPSLEPath = path.join(__dirname, '../data/questions-psle.json');

const questionsP1P2 = JSON.parse(fs.readFileSync(questionsP1P2Path, 'utf8'));
const questionsP3P4 = JSON.parse(fs.readFileSync(questionsP3P4Path, 'utf8'));
const questionsP5P6 = JSON.parse(fs.readFileSync(questionsP5P6Path, 'utf8'));
const questionsChallenging = JSON.parse(fs.readFileSync(questionsChallengingPath, 'utf8'));
const questionsPSLE = JSON.parse(fs.readFileSync(questionsPSLEPath, 'utf8'));

const allQuestions = [
  ...questionsP1P2,
  ...questionsP3P4,
  ...questionsP5P6,
  ...questionsChallenging,
  ...questionsPSLE
];

console.log(`🔍 Validating ${allQuestions.length} questions...\n`);

const issues = [];

function validateQuestion(q) {
  const questionIssues = [];
  
  // 1. Check required fields
  if (!q.id) questionIssues.push('Missing ID');
  if (!q.category) questionIssues.push('Missing category');
  if (!q.template) questionIssues.push('Missing template');
  if (!q.options || !Array.isArray(q.options)) questionIssues.push('Missing or invalid options');
  if (q.answer === undefined) questionIssues.push('Missing answer field');
  
  // 2. Check options array
  if (q.options) {
    if (q.options.length !== 4) {
      questionIssues.push(`Invalid options count: ${q.options.length} (should be 4)`);
    }
    
    // Check for null/undefined options
    q.options.forEach((opt, idx) => {
      if (opt === null || opt === undefined) {
        questionIssues.push(`Option ${idx} is null/undefined`);
      }
    });
    
    // Check for duplicate options
    const uniqueOptions = new Set(q.options);
    if (uniqueOptions.size < q.options.length) {
      questionIssues.push(`Duplicate options: [${q.options.join(', ')}]`);
    }
  }
  
  // 3. Check answer index validity
  if (q.answer !== undefined && q.options) {
    if (q.answer < 0 || q.answer >= q.options.length) {
      questionIssues.push(`Invalid answer index: ${q.answer} (options length: ${q.options.length})`);
    }
    
    // Check if correct_answer matches options[answer]
    if (q.correct_answer && q.options[q.answer] !== q.correct_answer) {
      questionIssues.push(`Mismatch: correct_answer="${q.correct_answer}" but options[${q.answer}]="${q.options[q.answer]}"`);
    }
  }
  
  // 4. Check for negative numbers in options
  const hasNegative = q.options && q.options.some(opt => {
    const num = parseFloat(opt);
    return !isNaN(num) && num < 0;
  });
  if (hasNegative) {
    questionIssues.push(`Has negative numbers: [${q.options.join(', ')}]`);
  }
  
  // 5. Validate math based on category
  if (q.options && q.answer !== undefined) {
    const categoryIssue = validateByCategory(q);
    if (categoryIssue) questionIssues.push(categoryIssue);
  }
  
  return questionIssues;
}

function validateByCategory(q) {
  const template = q.template || '';
  const correctAnswer = q.options[q.answer];
  
  try {
    switch (q.category) {
      case 'Addition':
        return validateAddition(template, correctAnswer);
      case 'Subtraction':
        return validateSubtraction(template, correctAnswer);
      case 'Multiplication':
        return validateMultiplication(template, correctAnswer);
      case 'Division':
        return validateDivision(template, correctAnswer);
      case 'Fractions':
        return validateFractions(template, correctAnswer);
      case 'Percentage':
        return validatePercentage(template, correctAnswer);
      case 'Money':
        return validateMoney(template, correctAnswer);
      default:
        return null; // Skip validation for other categories
    }
  } catch (e) {
    return `Validation error: ${e.message}`;
  }
}

function extractNumbers(text) {
  // Extract all numbers from text, including decimals and fractions
  const numbers = text.match(/\d+\.?\d*/g);
  return numbers ? numbers.map(n => parseFloat(n)) : [];
}

function validateAddition(template, answer) {
  // Pattern: "X items and Y more" or "X plus Y"
  const match = template.match(/(\d+)\s+(?:items?|coins?|points?|tasks?).+?(\d+)\s+(?:more|items?|coins?|points?|tasks?)/i) ||
                template.match(/(\d+)\s+and\s+(\d+)/i) ||
                template.match(/(\d+)\s+plus\s+(\d+)/i);
  
  if (match) {
    const a = parseInt(match[1]);
    const b = parseInt(match[2]);
    const expected = a + b;
    const actual = parseFloat(answer);
    
    if (Math.abs(expected - actual) > 0.01) {
      return `Addition error: ${a} + ${b} = ${expected}, but answer is ${answer}`;
    }
  }
  return null;
}

function validateSubtraction(template, answer) {
  // Pattern: "had X and gave/lost/used Y"
  const match = template.match(/(\d+)\s+(?:items?|coins?|points?).+?(?:gave|lost|used|subtracted?)\s+(\d+)/i) ||
                template.match(/(\d+)\s+minus\s+(\d+)/i);
  
  if (match) {
    const a = parseInt(match[1]);
    const b = parseInt(match[2]);
    
    // Check if subtraction would be negative
    if (a < b) {
      return `Illogical: ${a} - ${b} = ${a - b} (negative result)`;
    }
    
    const expected = a - b;
    const actual = parseFloat(answer);
    
    if (Math.abs(expected - actual) > 0.01) {
      return `Subtraction error: ${a} - ${b} = ${expected}, but answer is ${answer}`;
    }
  }
  return null;
}

function validateMultiplication(template, answer) {
  const match = template.match(/(\d+)\s+(?:groups?|times?|each).+?(\d+)/i) ||
                template.match(/(\d+)\s+multiplied by\s+(\d+)/i) ||
                template.match(/(\d+)\s+x\s+(\d+)/i);
  
  if (match) {
    const a = parseInt(match[1]);
    const b = parseInt(match[2]);
    const expected = a * b;
    const actual = parseFloat(answer);
    
    if (Math.abs(expected - actual) > 0.01) {
      return `Multiplication error: ${a} × ${b} = ${expected}, but answer is ${answer}`;
    }
  }
  return null;
}

function validateDivision(template, answer) {
  const match = template.match(/(\d+)\s+(?:items?|coins?|tasks?).+?(?:equally|share|split|distribute).+?(\d+)/i) ||
                template.match(/(\d+)\s+divided by\s+(\d+)/i);
  
  if (match) {
    const a = parseInt(match[1]);
    const b = parseInt(match[2]);
    
    if (b === 0) {
      return `Division by zero: ${a} ÷ 0`;
    }
    
    const expected = Math.floor(a / b);
    const actual = parseFloat(answer);
    
    if (Math.abs(expected - actual) > 0.01) {
      return `Division error: ${a} ÷ ${b} = ${expected}, but answer is ${answer}`;
    }
  }
  return null;
}

function validateFractions(template, answer) {
  // Check if answer is a fraction format
  if (typeof answer === 'string' && answer.includes('/')) {
    const [num, denom] = answer.split('/').map(n => parseInt(n.trim()));
    
    if (isNaN(num) || isNaN(denom)) {
      return `Invalid fraction format: ${answer}`;
    }
    
    if (denom === 0) {
      return `Invalid fraction: denominator is zero (${answer})`;
    }
    
    if (num < 0 || denom < 0) {
      return `Negative fraction: ${answer}`;
    }
  } else if (template.includes('/')) {
    // Check if it's a "fraction of remainder" problem - these often have whole number answers
    const isFractionOfRemainder = template.toLowerCase().includes('remainder') || 
                                   template.toLowerCase().includes('remaining') ||
                                   template.toLowerCase().includes('left');
    
    // Only flag as error if it's NOT a fraction-of-remainder problem
    if (!isFractionOfRemainder) {
      return `Template has fractions but answer is not a fraction: ${answer}`;
    }
  }
  
  return null;
}

function validatePercentage(template, answer) {
  const match = template.match(/(\d+)%\s+of\s+(\d+)/i);
  
  if (match) {
    const percent = parseInt(match[1]);
    const total = parseInt(match[2]);
    const expected = Math.round((percent / 100) * total);
    const actual = parseFloat(answer);
    
    if (Math.abs(expected - actual) > 1) { // Allow 1 unit tolerance for rounding
      return `Percentage error: ${percent}% of ${total} = ${expected}, but answer is ${answer}`;
    }
  }
  return null;
}

function validateMoney(template, answer) {
  // Pattern: "bought for $X and paid with $Y"
  const match = template.match(/\$(\d+)\s+and\s+paid\s+(?:with\s+)?\$(\d+)/i) ||
                template.match(/paid\s+(?:with\s+)?\$(\d+).+?\$(\d+)/i);
  
  if (match) {
    const cost = parseInt(match[1]);
    const paid = parseInt(match[2]);
    
    if (paid < cost) {
      return `Illogical: paid $${paid} for $${cost} item (underpaid)`;
    }
    
    const expected = paid - cost;
    const actual = parseFloat(answer);
    
    if (Math.abs(expected - actual) > 0.01) {
      return `Money error: $${paid} - $${cost} = $${expected}, but answer is ${answer}`;
    }
  }
  return null;
}

const { applyToQuestion, hasUnreplacedToken } = require('./../js/token-replace');

const SAMPLE_PEOPLE = [
  [
    { name: 'Aisha', gender: 'female' },
    { name: 'Mei', gender: 'female' },
    { name: 'Nora', gender: 'female' }
  ],
  [
    { name: 'Ben', gender: 'male' },
    { name: 'Omar', gender: 'male' },
    { name: 'Leo', gender: 'male' }
  ]
];

const PLACEHOLDER_DIAGRAM = /Visual Aid|Visual Guide|Visual Representation|Details in question|Setup\/Condition|See question|refer to text|Part\/Option|Component X|Configuration A|Diagram - /;
const MISSING_FIGURE = /\b(diagram|graph|figure)s?\b|as shown|shown below|shown above/i;

function collectTokenIssues(q) {
  const found = [];
  SAMPLE_PEOPLE.forEach((people, pass) => {
    const rendered = applyToQuestion(q, people);
    const fields = ['template', 'explanation', 'correct_answer', 'experiment_setup', 'experiment_data', 'diagram'];
    fields.forEach((field) => {
      if (hasUnreplacedToken(rendered[field])) {
        found.push(`Unreplaced token in ${field} after substitution (sample ${pass + 1})`);
      }
    });
    const seenOptions = new Set();
    (rendered.options || []).forEach((option, index) => {
      if (hasUnreplacedToken(option)) {
        found.push(`Unreplaced token in option ${index} after substitution (sample ${pass + 1})`);
      }
      if (seenOptions.has(option)) {
        found.push(`Duplicate option after substitution (sample ${pass + 1}): ${option}`);
      }
      seenOptions.add(option);
    });
    if (rendered.options && rendered.answer != null && rendered.correct_answer !== rendered.options[rendered.answer]) {
      found.push('Substituted correct answer does not match the checked option');
    }
  });
  return found;
}

function isCleanPrimaryAnswer(text) {
  const value = String(text || '').trim();
  if (/^\d+$/.test(value)) return true;
  if (/^\$\d+(?:\.\d{1,2})?$/.test(value)) return true;
  if (/^\d+(?:\.\d+)?\s*(?:ml|cm|m|km|kg|g|min|mins|minutes|h|hr|hrs|hours?)$/i.test(value)) return true;
  if (/^\d+\s*:\s*\d+$/.test(value)) return true;
  if (/^\d{1,2}:\d{2}/.test(value)) return true;
  return false;
}

function mathAnswerIssues(q) {
  const found = [];
  const answer = q.correct_answer != null ? String(q.correct_answer).trim() : '';
  const displayed = [q.template, answer].concat(q.options || []).join('\n');
  if (/\d+\.0+\b/.test(displayed)) {
    found.push(`Trailing .0 in a displayed number (${answer || 'see template'})`);
  }
  if (q.category === 'Ratios' || q.category === 'Averages') {
    if (!isCleanPrimaryAnswer(answer)) {
      found.push(`Ratio/average answer is not a whole number or a clean primary value: ${answer}`);
    }
  }
  const meeting = String(q.template || '').match(/(\d+)\s*km apart[\s\S]*?(\d+)\s*km\/h and (\d+)\s*km\/h/i);
  if (meeting && /speed/i.test(q.category || '')) {
    const exact = Number(meeting[1]) / (Number(meeting[2]) + Number(meeting[3]));
    const numeric = parseFloat(answer);
    const rounding = String(q.template || '').match(/(\d+)\s*decimal place/i);
    const expected = rounding ? Number(exact.toFixed(Number(rounding[1]))) : exact;
    if (!Number.isFinite(numeric) || Math.abs(expected - numeric) > 1e-6) {
      found.push(`Meeting time ${answer} does not match ${meeting[1]} ÷ (${meeting[2]} + ${meeting[3]})`);
    }
  }
  const fraction = answer.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fraction) {
    const numerator = Number(fraction[1]);
    const denominator = Number(fraction[2]);
    const divisor = (function gcd(a, b) { return b ? gcd(b, a % b) : a; })(numerator, denominator);
    if (divisor !== 1) found.push(`Fraction answer is not in lowest terms: ${answer}`);
    if (denominator > 20 && numerator % denominator !== 0) {
      found.push(`Fraction answer is not sensible for primary level: ${answer}`);
    }
  }
  return found;
}

function pushIssues(q, questionIssues) {
  if (!questionIssues.length) return;
  issues.push({
    id: q.id,
    difficulty: q.difficulty,
    category: q.category,
    template: q.template ? q.template.substring(0, 80) + '...' : 'N/A',
    issues: questionIssues
  });
}

// Validate all questions
allQuestions.forEach(q => {
  pushIssues(q, validateQuestion(q).concat(collectTokenIssues(q), mathAnswerIssues(q)));
});

const seenMathIds = new Map();
allQuestions.forEach((q) => {
  const key = String(q.id);
  if (seenMathIds.has(key)) {
    pushIssues(q, [`Duplicate math id ${key} also used in ${seenMathIds.get(key)}`]);
  } else {
    seenMathIds.set(key, q.difficulty || 'unknown');
  }
});

const otherBanks = [
  ['../data/questions-english.json', 'english'],
  ['../data/questions-chinese.json', 'chinese'],
  ['../data/questions-science.json', 'science'],
  ['../data/questions-science-p6.json', 'science']
];

otherBanks.forEach(([rel]) => {
  const bank = JSON.parse(fs.readFileSync(path.join(__dirname, rel), 'utf8'));
  bank.forEach((q) => {
    const questionIssues = collectTokenIssues(q);
    if (PLACEHOLDER_DIAGRAM.test(q.diagram || '')) {
      questionIssues.push('Placeholder diagram refers to a figure that is not in the question');
    }
    if (MISSING_FIGURE.test(q.template || '') && (!q.diagram || PLACEHOLDER_DIAGRAM.test(q.diagram || ''))) {
      questionIssues.push('Stem refers to a diagram or graph that is not rendered');
    }
    if (/。\s*[.。]/.test(q.explanation || '')) {
      questionIssues.push('Explanation has doubled punctuation');
    }
    pushIssues(q, questionIssues);
  });
});

// Report results
console.log(`\n${'='.repeat(80)}`);
console.log(`📊 VALIDATION RESULTS`);
console.log(`${'='.repeat(80)}\n`);

if (issues.length === 0) {
  console.log('✅ All questions passed validation!');
  console.log(`\n📈 Summary:`);
  console.log(`  Total questions: ${allQuestions.length}`);
  console.log(`  P1-P2: ${questionsP1P2.length}`);
  console.log(`  P3-P4: ${questionsP3P4.length}`);
  console.log(`  P5-P6: ${questionsP5P6.length}`);
  console.log(`  Challenging: ${questionsChallenging.length}`);
  console.log(`  PSLE: ${questionsPSLE.length}`);
  console.log(`  Issues found: 0`);
} else {
  console.log(`❌ Found ${issues.length} questions with issues:\n`);
  
  // Group by category
  const byCategory = {};
  issues.forEach(issue => {
    if (!byCategory[issue.category]) {
      byCategory[issue.category] = [];
    }
    byCategory[issue.category].push(issue);
  });
  
  Object.keys(byCategory).sort().forEach(category => {
    console.log(`\n📁 ${category} (${byCategory[category].length} issues):`);
    console.log(`${'─'.repeat(80)}`);
    
    byCategory[category].forEach(issue => {
      console.log(`\n  Q${issue.id} [${issue.difficulty}]:`);
      console.log(`  Template: ${issue.template}`);
      issue.issues.forEach(i => {
        console.log(`    ❌ ${i}`);
      });
    });
  });
  
  console.log(`\n\n📈 Summary:`);
  console.log(`  Total questions: ${allQuestions.length}`);
  console.log(`  Issues found: ${issues.length}`);
  console.log(`  Pass rate: ${((1 - issues.length / allQuestions.length) * 100).toFixed(1)}%`);
}

console.log(`\n${'='.repeat(80)}\n`);

if (issues.length > 0) {
  process.exit(1);
}
