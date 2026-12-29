import { L } from "./locale.js?v=16";
export const guides = {
  "study-strategies": {
    brief: L(
      "一堂简短的学习策略课，能让学生改变学习习惯吗？作者比较两个学年的前后问卷，再考察策略使用与课程成绩的关系。先分清行为改变与成绩变化。",
    ),
    terms: [
      L("spacing · 间隔学习"),
      L("self-testing · 自我测试"),
      L("self-report · 自我报告"),
    ],
    toc: [
      [1, L("摘要与背景")],
      [4, L("研究问题与方法")],
      [7, L("问卷结果")],
      [9, L("间隔学习 · 图 2")],
      [11, L("自我测试")],
      [13, L("课程成绩 · 表 5")],
      [14, L("讨论")],
      [16, L("研究局限")],
      [18, L("参考文献")],
    ],
    route: [1, 4, 9, 14, 16],
  },
  intentionality: {
    brief: L(
      "同一个动作，换一种描述会改变我们对行为意图的判断吗？五项研究比较具体动作与抽象目标，考察情境及心理状态的影响。",
    ),
    terms: [
      L("intentionality · 意向性"),
      L("motive · 动机"),
      L("action identification · 行动识别"),
    ],
    toc: [
      [1, L("摘要与理论")],
      [5, L("实验方法")],
      [8, L("第二项研究")],
      [12, L("综合讨论")],
      [16, L("参考文献")],
    ],
    route: [1, 5, 8, 12],
  },
  "proxy-learning": {
    brief: L(
      "当系统优化的代理指标无法反映用户真正关心的属性时，学习会失效吗？作者通过数学分析和强化学习模拟研究表征不完整的后果。",
    ),
    terms: [
      L("proxy · 代理指标"),
      L("representation · 表征"),
      L("reinforcement learning · 强化学习"),
    ],
    toc: [
      [1, L("摘要与问题")],
      [4, L("公平性")],
      [9, L("数学模型")],
      [22, L("分析与模拟")],
      [29, L("讨论与结论")],
      [31, L("参考文献")],
    ],
    route: [1, 9, 22, 29],
  },
};
export function demo(doc) {
  const rows = [
    [
      "林悦",
      11,
      "in Year 1, the intervention section had an 8.3% increase",
      "第一年干预班的自测比例提高了。第二年也有同样的增长吗？",
    ],
    [
      "张宁",
      9,
      "there were significant differences in self-reported spacing by section for Year 1",
      "图 2 讨论的是间隔学习。我会把两个学年分开看，第二年班级间差异没有达到显著水平。",
    ],
    [
      "陈浩",
      16,
      "the study did not randomly assign students to particular sections.",
      "班级并非随机分配。即使成绩不同，也要考虑选课差异。",
    ],
    [
      "王可",
      14,
      "did not correlate with an increased final grade.",
      "我之前想把一次讲解直接推广到所有课程。这里区分了新采用和持续使用，课堂可能还需要后续练习。",
    ],
    [
      "张宁",
      11,
      "the intervention section had virtually no change",
      "第二年干预班几乎没变，对照班却下降了。维持行为也算效果吗？",
      1,
    ],
  ];
  return {
    doc,
    code: "READ2027",
    name: "学习科学与教育研究 · 体验组",
    task: "一次学习策略干预改变了什么？区分行为与成绩，用一句原文回应同伴。",
    members: rows.slice(0, 4).map((r) => r[0]),
    posts: rows.map(([author, page, quote, body, ref]) => ({
      author,
      page,
      quote,
      body,
      ref,
      kind: ref ? "回应" : "观点",
      sample: true,
    })),
  };
}
const synonyms = [
  [
    /随机|分组|因果|局限|限制|偏差|偏倚/,
    "randomly assign randomization limitations bias confounding control groups",
  ],
  [
    /方法|设计|样本|实验|研究对象|调查/,
    "methods participants procedure sample survey design recruitment experiment",
  ],
  [
    /结果|发现|贡献|结论|创新|主要/,
    "results findings discussion conclusion found demonstrate",
  ],
  [/成绩|得分|分数/, "grade performance scores"],
  [/间隔/, "spacing"],
  [/自测|自我测试/, "self-testing"],
  [/干预/, "intervention"],
  [/意图|意向/, "intentionality intentional"],
  [/代理/, "proxy proxies"],
  [/表征/, "representation"],
  [/图\s*\d/, "fig figure"],
  [/表\s*\d/, "table"],
];
export function terms(pages) {
  const freq = new Map();
  for (const p of pages)
    for (const w of p.toLowerCase().match(/[a-z][a-z-]{5,}/g) || []) {
      if (
        !/^(should|could|would|during|between|because|authors?|however|across|research|figure|copyright|journal|https?|results?|discussion|university|different|current|sample|participants?|studies|article|available|reported|following|students?|through|science|doi|published|volume|section|biology|under|which|these|present|their|training|significant|compared|analysis|although|within|other|without|information)$/.test(
          w,
        )
      )
        freq.set(w, 1 + (freq.get(w) || 0));
    }
  return [...freq]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map((r) => r[0]);
}
export function retrieve(pages, query, mode, q, page) {
  // Keep the original search words and add variants for bilingual retrieval.
  const variants = query.replace(
    /[隨機組績測試結論間隔響實驗圖標徵為調查樣學習]/g,
    (c) =>
      "随机组绩测试结论间隔响实验图标征为调查样学习"[
        "隨機組績測試結論間隔響實驗圖標徵為調查樣學習".indexOf(c)
      ],
  );
  if (variants !== query) query += " " + variants;
  const result = [],
    pool = [];
  function add(r) {
    if (r?.text && !result.some((x) => x.page === r.page && x.text === r.text))
      result.push({ page: r.page, text: r.text });
  }
  if (q) add(q);
  if (["翻译", "解释"].includes(mode)) return result;
  const expanded =
    query +
    " " +
    synonyms
      .filter(([r]) => r.test(query))
      .map((x) => x[1])
      .join(" ");
  const words = [
    ...new Set(
      expanded.toLowerCase().match(/[a-z][a-z-]{2,}|[\u4e00-\u9fff]{2,}/g) ||
        [],
    ),
  ].filter(
    (w) =>
      ![
        "the",
        "and",
        "for",
        "what",
        "how",
        "that",
        "this",
        "are",
        "why",
      ].includes(w),
  );
  const grams = words.flatMap((w) =>
    /[\u4e00-\u9fff]/.test(w)
      ? Array.from(w.slice(1), (_, i) => w.slice(i, i + 2))
      : [w],
  );
  const ref = query.match(/(table|fig(?:ure)?|图|圖|表)\s*(\d+)/i);
  for (const [i, p] of pages.entries()) {
    if (mode === "本页" && i + 1 !== page) continue;
    for (let j = 0; j < p.length; j += 500) {
      let start = j,
        end = j + 620;
      const after = p.slice(j, j + 105).search(/[。！？]|[.!?] /);
      if (j && after >= 0 && after < 10) start = j + after + 1;
      const tail = p.slice(end - 110, end).search(/[。！？]|[.!?] /);
      if (tail >= 0) end = end - 110 + tail + 1;
      else if (end < p.length) {
        const cut = p.slice(end, end + 120).search(/[。！？]|\. (?=[A-Z])/);
        if (cut >= 0) end += cut + 1;
      }
      const text = p.slice(start, end).trim(),
        s = text.toLowerCase();
      let score = grams.reduce(
        (v, w) => v + (s.includes(w) ? (w.length > 6 ? 3 : 1) : 0),
        0,
      );
      if (
        ref &&
        new RegExp(
          (/table|表/i.test(ref[1]) ? "table" : "fig(?:ure)?") +
            "\\.?\\s*" +
            ref[2] +
            "\\b",
          "i",
        ).test(text)
      )
        score += 20;
      if (/随机|分组|因果/.test(query) && /random(ly|iz)|随机/.test(s))
        score += 12;
      if (/成绩/.test(query) && /grade/.test(s)) score += 4;
      if (
        /自测|自我测试|self-test/.test(query) &&
        /成绩|grade/.test(query) &&
        /self-testing.{0,65}(positively|negatively) correlated/i.test(s)
      )
        score += 25;
      if (
        /成绩|grade/.test(query) &&
        /correlat|predict|associat/.test(s) &&
        /grade|score/.test(s)
      )
        score += 10;
      if (/自我测试|自测|self-test/.test(query) && /self-? ?test/.test(s))
        score += 6;
      if (
        /随机|分组|random assignment|randomly assigned/i.test(query) &&
        /randomly assign/.test(s)
      )
        score += 18;
      if (
        /随机|分组|random assignment|randomly assigned/i.test(query) &&
        /did not randomly/.test(s)
      )
        score += 8;
      if ((s.match(/\d/g) || []).length > 75) score -= 12;
      if (j === 0 && i === 0) score += 0.2;
      pool.push({ score, text, page: i + 1 });
    }
  }
  if (["概览", "任务"].includes(mode)) {
    for (const r of [
      /abstract|摘要/i,
      /method|procedure|participants|方法/i,
      /results|we found|结果/i,
      /discussion|conclusion|讨论|结论/i,
      /limitations|局限/i,
    ])
      add(pool.find((x) => r.test(x.text)));
  }
  pool.sort((a, b) => b.score - a.score);
  for (const r of pool) {
    if (result.length >= 6) break;
    if (!result.some((x) => x.page === r.page) && r.score > 0) add(r);
  }
  for (const r of pool) {
    if (result.length >= 6) break;
    if (r.score > 0 || mode === "本页" || result.length < 2) add(r);
  }
  return result;
}
