# 本地依赖与来源

- `core/capture.js`、`core/control.js`、`core/device-rtc.js` 来自 [iphone-agent-harness commit b6e8ec900ce3eb902ad3dff3553a5adf3efc2e2f](https://github.com/cccat6/iphone-agent-harness/tree/b6e8ec900ce3eb902ad3dff3553a5adf3efc2e2f/apps/web/core)，MIT 许可证见 `UPSTREAM-LICENSE`。`device-url.js` 摘取改造自上游 `device.js`，进一步只允许局域网地址；`device-rtc.js` 仅允许 `POST /v1/xhs/frame`。原 RTC 设计不是通用 HTTP 直连，需要兼容的固件。
- `tesseract/` 包含 [Tesseract.js 5.1.1](https://github.com/naptha/tesseract.js/tree/v5.1.1) 和 [tesseract.js-core 5.1.1](https://github.com/naptha/tesseract.js-core/tree/v5.1.1) 浏览器构建，Apache-2.0，许可证及构建附带声明保存在该目录。只使用本地资源。
- `chi_sim.traineddata.gz` 取自 [naptha/tessdata 4.0.0_best_int](https://github.com/naptha/tessdata/blob/806cd9adc8c6e8abc11c782db1818c990576bebc/4.0.0_best_int/chi_sim.traineddata.gz)，SHA-256 `b8a23f10c7de500891eb458a8adc9cc58ab7f242f08b7d149f5e9aea4ad5db7c`。数据来源为 [Tessdata Best](https://github.com/tesseract-ocr/tessdata_best)，Apache-2.0，许可证见 `tesseract/LICENSE-core`。
- `pinyin/pinyin.mjs` 来自 [pinyin-pro 3.27.0](https://github.com/zh-lx/pinyin-pro/tree/v3.27.0)，MIT，许可证见 `pinyin/LICENSE`。
