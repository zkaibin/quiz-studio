/**
 * Replace character and pronoun tokens in quiz text.
 * Used by the quiz runner and by content validation.
 *
 * People are { name, gender } in token-index order.
 * Unknown indexes fall back to "Student N" / male so a token is never left raw.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QuizTokens = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TOKEN_RE = /\{([A-Z][A-Z0-9_]*)_(\d+)\}/g;

  function personAt(people, index) {
    var person = people && people[index];
    if (person && person.name) {
      return {
        name: String(person.name),
        gender: person.gender === 'female' ? 'female' : 'male'
      };
    }
    return { name: 'Student ' + (index + 1), gender: 'male' };
  }

  function wordFor(type, person, index) {
    var female = person.gender === 'female';
    switch (type) {
      case 'CHARACTER':
      case 'DESCRIPTOR':
        return person.name;
      case 'HE_SHE':
        return female ? 'she' : 'he';
      case 'HE_SHE_CAP':
        return female ? 'She' : 'He';
      case 'HIM_HER':
        return female ? 'her' : 'him';
      case 'HIS_HER':
        return female ? 'her' : 'his';
      case 'HIS_HER_CAP':
        return female ? 'Her' : 'His';
      case 'HIS_HERS':
        return female ? 'hers' : 'his';
      case 'HIMSELF_HERSELF':
        return female ? 'herself' : 'himself';
      case 'NUMBER':
        return String(index + 1);
      default:
        return null;
    }
  }

  function substituteTokens(text, people) {
    if (typeof text !== 'string' || text.indexOf('{') === -1) return text;
    return text.replace(TOKEN_RE, function (match, type, idxStr) {
      var index = parseInt(idxStr, 10);
      var replacement = wordFor(type, personAt(people, index), index);
      return replacement == null ? match : replacement;
    });
  }

  var TEXT_FIELDS = [
    'template',
    'explanation',
    'correct_answer',
    'experiment_setup',
    'experiment_data',
    'diagram'
  ];

  function applyToQuestion(question, people) {
    var next = {};
    Object.keys(question || {}).forEach(function (key) {
      next[key] = question[key];
    });
    TEXT_FIELDS.forEach(function (field) {
      if (typeof next[field] === 'string') {
        next[field] = substituteTokens(next[field], people);
      }
    });
    if (Array.isArray(next.options)) {
      next.options = next.options.map(function (option) {
        return substituteTokens(String(option), people);
      });
    }
    if (Array.isArray(next.options) && next.answer != null && next.options[next.answer] != null) {
      next.correct_answer = next.options[next.answer];
    }
    return next;
  }

  function hasUnreplacedToken(value) {
    TOKEN_RE.lastIndex = 0;
    return typeof value === 'string' && /\{[A-Z][A-Z0-9_]*_\d+\}/.test(value);
  }

  return {
    substituteTokens: substituteTokens,
    applyToQuestion: applyToQuestion,
    hasUnreplacedToken: hasUnreplacedToken,
    TEXT_FIELDS: TEXT_FIELDS
  };
});
