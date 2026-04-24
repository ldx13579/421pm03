const { containsSensitiveWords, getSensitiveWords, filterSensitiveWords, validateContent } = require('../utils/sensitiveWords');
const { ErrorCodes } = require('./validators');

const SensitiveContentError = (message = '内容包含违规词汇', sensitiveWords = []) => ({
  success: false,
  code: 'CONTENT_VIOLATION',
  message,
  sensitiveWords
});

const extractTextFields = (obj, fieldsToCheck = null) => {
  if (!obj || typeof obj !== 'object') {
    return [];
  }

  const textFields = [];
  const keys = fieldsToCheck && fieldsToCheck.length > 0 ? fieldsToCheck : Object.keys(obj);

  for (const key of keys) {
    const value = obj[key];
    
    if (value === null || value === undefined) {
      continue;
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      textFields.push({ field: key, value: value.trim() });
    } else if (typeof value === 'object' && !Array.isArray(value)) {
      const nestedFields = extractTextFields(value);
      nestedFields.forEach(nf => {
        textFields.push({ field: `${key}.${nf.field}`, value: nf.value });
      });
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (typeof item === 'string' && item.trim().length > 0) {
          textFields.push({ field: `${key}[${index}]`, value: item.trim() });
        } else if (typeof item === 'object') {
          const nestedFields = extractTextFields(item);
          nestedFields.forEach(nf => {
            textFields.push({ field: `${key}[${index}].${nf.field}`, value: nf.value });
          });
        }
      });
    }
  }

  return textFields;
};

const checkSensitiveContent = (body, fieldsToCheck = null) => {
  const textFields = extractTextFields(body, fieldsToCheck);
  const violations = [];
  const allSensitiveWords = new Set();

  for (const { field, value } of textFields) {
    if (containsSensitiveWords(value)) {
      const sensitiveWords = getSensitiveWords(value);
      violations.push({
        field,
        sensitiveWords
      });
      sensitiveWords.forEach(word => allSensitiveWords.add(word));
    }
  }

  return {
    hasSensitive: violations.length > 0,
    violations,
    sensitiveWords: Array.from(allSensitiveWords)
  };
};

const sensitiveContentFilter = (options = {}) => {
  const {
    fieldsToCheck = null,
    rejectOnViolation = true,
    filterOnPass = false,
    errorMessage = '内容包含违规词汇，无法发布'
  } = options;

  return (req, res, next) => {
    if (!req.body || Object.keys(req.body).length === 0) {
      return next();
    }

    const result = checkSensitiveContent(req.body, fieldsToCheck);

    if (result.hasSensitive && rejectOnViolation) {
      return res.status(400).json(SensitiveContentError(
        errorMessage,
        result.sensitiveWords
      ));
    }

    if (filterOnPass && result.hasSensitive) {
      const textFields = extractTextFields(req.body, fieldsToCheck);
      for (const { field } of textFields) {
        const keys = field.split('.');
        let current = req.body;
        let parent = null;
        let lastKey = null;

        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          const arrayMatch = key.match(/^(\w+)\[(\d+)\]$/);
          
          if (arrayMatch) {
            const arrayKey = arrayMatch[1];
            const index = parseInt(arrayMatch[2]);
            if (i === keys.length - 1) {
              parent = current;
              lastKey = key;
            } else {
              current = current[arrayKey][index];
            }
          } else {
            if (i === keys.length - 1) {
              parent = current;
              lastKey = key;
            } else {
              current = current[key];
            }
          }
        }

        if (parent && lastKey !== null) {
          const arrayMatch = lastKey.match(/^(\w+)\[(\d+)\]$/);
          if (arrayMatch) {
            const arrayKey = arrayMatch[1];
            const index = parseInt(arrayMatch[2]);
            parent[arrayKey][index] = filterSensitiveWords(parent[arrayKey][index]);
          } else {
            parent[lastKey] = filterSensitiveWords(parent[lastKey]);
          }
        }
      }
    }

    req.contentFilterResult = result;
    next();
  };
};

const requireContentReview = (fieldsToCheck = null) => {
  return sensitiveContentFilter({
    fieldsToCheck,
    rejectOnViolation: true,
    errorMessage: '内容包含违规词汇，请检查后重新提交'
  });
};

const filterContent = (fieldsToCheck = null) => {
  return sensitiveContentFilter({
    fieldsToCheck,
    rejectOnViolation: false,
    filterOnPass: true
  });
};

const validateAndFilterContent = (fieldsToCheck = null) => {
  return (req, res, next) => {
    if (!req.body || Object.keys(req.body).length === 0) {
      return next();
    }

    const result = checkSensitiveContent(req.body, fieldsToCheck);

    if (result.hasSensitive) {
      const textFields = extractTextFields(req.body, fieldsToCheck);
      for (const { field } of textFields) {
        const keys = field.split('.');
        let current = req.body;
        let parent = null;
        let lastKey = null;

        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          const arrayMatch = key.match(/^(\w+)\[(\d+)\]$/);
          
          if (arrayMatch) {
            const arrayKey = arrayMatch[1];
            const index = parseInt(arrayMatch[2]);
            if (i === keys.length - 1) {
              parent = current;
              lastKey = key;
            } else {
              current = current[arrayKey][index];
            }
          } else {
            if (i === keys.length - 1) {
              parent = current;
              lastKey = key;
            } else {
              current = current[key];
            }
          }
        }

        if (parent && lastKey !== null) {
          const arrayMatch = lastKey.match(/^(\w+)\[(\d+)\]$/);
          if (arrayMatch) {
            const arrayKey = arrayMatch[1];
            const index = parseInt(arrayMatch[2]);
            parent[arrayKey][index] = filterSensitiveWords(parent[arrayKey][index]);
          } else {
            parent[lastKey] = filterSensitiveWords(parent[lastKey]);
          }
        }
      }

      req.contentFilterResult = result;
      req.contentWasFiltered = true;
    }

    next();
  };
};

module.exports = {
  SensitiveContentError,
  extractTextFields,
  checkSensitiveContent,
  sensitiveContentFilter,
  requireContentReview,
  filterContent,
  validateAndFilterContent
};
