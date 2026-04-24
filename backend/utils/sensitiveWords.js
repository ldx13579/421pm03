const DEFAULT_SENSITIVE_WORDS = [
  '广告', '赌博', '色情', '毒品', '暴力', '恐怖',
  '诈骗', '传销', '洗钱', '走私', '偷税',
  '法轮功', '邪教', '反动', '分裂',
  '习近平', '胡锦涛', '温家宝', '李克强', '中央',
  '共产党', '党委书记', '政府', '国家领导人',
  '台湾独立', '台独', '西藏独立', '疆独',
  '六四', '天安门', '民运', '维权',
  '枪支', '弹药', '爆炸物', '管制刀具',
  '假币', '假证', '假发票',
  '发票', '代开发票', '办证',
  '催债', '讨债', '高利贷',
  '卖淫', '嫖娼', '约炮', '一夜情',
  '迷药', '安眠药', '镇静剂',
  '代孕', '捐卵', '精子',
  '代考', '替考', '答案',
  '外挂', '私服', '刷钻',
  '中奖', '抽奖', '领奖',
  '点击查看', '请点击', '免费领取',
  '贷款', '借款', '信用卡', '套现',
  '直销', '微商', '代理',
  '刷信誉', '刷好评', '刷单',
  '麻将', '扑克', '六合彩',
  '中奖', '幸运', '彩票',
  '赚钱', '发财', '暴富',
  '返利', '返现', '分红',
  '传销', '直销', '拉人头',
  '骗人', '骗子', '欺诈',
  '去死', '自杀', '杀',
  '强奸', '轮奸', '奸淫',
  '傻逼', '傻逼', '傻逼',
  '操你妈', '日你妈', '草泥马',
  '他妈的', '去你妈的',
  '混蛋', '王八蛋', '龟孙子',
  '婊子', '贱人', '骚货',
  '脑残', '弱智', '白痴',
  '垃圾', '废物', '人渣'
];

let customSensitiveWords = [];

class SensitiveWordFilter {
  constructor() {
    this.sensitiveMap = {};
    this.isValidMap = false;
    this.buildMap();
  }

  buildMap() {
    const allWords = [...DEFAULT_SENSITIVE_WORDS, ...customSensitiveWords];
    this.sensitiveMap = {};
    
    for (const word of allWords) {
      if (!word || typeof word !== 'string') continue;
      
      let currentMap = this.sensitiveMap;
      
      for (let i = 0; i < word.length; i++) {
        const char = word[i];
        if (!currentMap[char]) {
          currentMap[char] = {};
        }
        currentMap = currentMap[char];
        
        if (i === word.length - 1) {
          currentMap.isEnd = true;
        }
      }
    }
    
    this.isValidMap = true;
  }

  addWords(words) {
    if (!Array.isArray(words)) {
      words = [words];
    }
    customSensitiveWords = [...customSensitiveWords, ...words];
    this.buildMap();
  }

  removeWords(words) {
    if (!Array.isArray(words)) {
      words = [words];
    }
    customSensitiveWords = customSensitiveWords.filter(w => !words.includes(w));
    this.buildMap();
  }

  check(text) {
    if (!text || typeof text !== 'string') {
      return { hasSensitive: false, sensitiveWords: [] };
    }

    if (!this.isValidMap) {
      this.buildMap();
    }

    const sensitiveWords = [];
    let currentMap = this.sensitiveMap;
    let startIndex = 0;
    let currentIndex = 0;

    while (currentIndex < text.length) {
      const char = text[currentIndex];
      
      if (currentMap[char]) {
        currentMap = currentMap[char];
        
        if (currentMap.isEnd) {
          const word = text.slice(startIndex, currentIndex + 1);
          if (!sensitiveWords.includes(word)) {
            sensitiveWords.push(word);
          }
        }
        
        currentIndex++;
      } else {
        startIndex++;
        currentIndex = startIndex;
        currentMap = this.sensitiveMap;
      }
    }

    return {
      hasSensitive: sensitiveWords.length > 0,
      sensitiveWords
    };
  }

  filter(text, replaceChar = '*') {
    if (!text || typeof text !== 'string') {
      return text;
    }

    const result = this.check(text);
    
    if (!result.hasSensitive) {
      return text;
    }

    let filteredText = text;
    
    for (const word of result.sensitiveWords) {
      const regex = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      filteredText = filteredText.replace(regex, replaceChar.repeat(word.length));
    }

    return filteredText;
  }
}

const filter = new SensitiveWordFilter();

const containsSensitiveWords = (text) => {
  return filter.check(text).hasSensitive;
};

const filterSensitiveWords = (text, replaceChar = '*') => {
  return filter.filter(text, replaceChar);
};

const getSensitiveWords = (text) => {
  return filter.check(text).sensitiveWords;
};

const addCustomSensitiveWords = (words) => {
  filter.addWords(words);
};

const removeCustomSensitiveWords = (words) => {
  filter.removeWords(words);
};

const validateContent = (content, fields = ['content']) => {
  if (!content) {
    return { valid: true, errors: [] };
  }

  const errors = [];
  const checkedFields = [];

  for (const field of fields) {
    const fieldValue = typeof content === 'string' ? content : content[field];
    
    if (fieldValue && typeof fieldValue === 'string') {
      const result = filter.check(fieldValue);
      if (result.hasSensitive) {
        errors.push(`"${field}"包含敏感词: ${result.sensitiveWords.join(', ')}`);
        checkedFields.push({
          field,
          hasSensitive: true,
          sensitiveWords: result.sensitiveWords
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    checkedFields
  };
};

module.exports = {
  SensitiveWordFilter,
  filter,
  containsSensitiveWords,
  filterSensitiveWords,
  getSensitiveWords,
  addCustomSensitiveWords,
  removeCustomSensitiveWords,
  validateContent,
  DEFAULT_SENSITIVE_WORDS
};
