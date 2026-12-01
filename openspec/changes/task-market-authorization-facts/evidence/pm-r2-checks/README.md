# PM二审检查：原始结果与身份

**当前结果：固定clean592完整npm run check已exit0，4429项/4228PASS/0FAIL/201条件SKIP，构建592成功；高危audit exit0（high0/critical0/moderate2）。** 下文“仍在运行”是先前检查点原文，最终完整日志/退出码及build现已单列进manifest，不用旧局部结果替代。用户截图确认、PR/head CI与main CI仍待后续。

`manifest.json` 的 `associated_candidate` 只是归档分组；每项 `run_identity` 分别说明实际运行阶段。不能把提交前局部结果冒充最终592的完整检查。日志gzip保留原字节（mtime=0），不截断、改写或把失败替换成通过。

- baseline-817：首审原探针原样运行1PASS/2FAIL；两个FAIL发生在修正后的authorize提前409，而原探针原本预期先授权再检查发布。另存拒绝阶段正确断言后3/3PASS，授权/工作/transport为零；原输出和原脚本均保留。
- 原817全量实际共有8条约10秒失败（SDK-04两条、issue-121-round2三条、A1/R2 user-carryover两条、G/S跨目标版本一条），尚未完成全套时，PM为修正候选释放资源并停止仅已证任务后代进程，工具实际退出143。原失败/不完整日志/操作记录保留，不计全量PASS；只有相同未变817的issue-121-round2文件随后单跑6/6PASS，该控制不覆盖其余5条；全部8条初始根因仍UNKNOWN，没有改超时或削弱断言。
- SDK修正先有永久RED；预提交局部14项通过。69c标准check被新独立SDK测试文件的直接ProjectAgent导入拦截，suite未执行。将同一测试及断言移入现已核准的`external-agent-port-host.test.ts`后边界通过，未修改规则或扩白名单。新23项SDK/投影/引用/祖先接缝通过，实际产品字节与最终592相同，测试当时为未提交位置调整。
- 最终固定59236f6e13d89fd56ed346326fd68ab1e6e7bf32的`full-check-02`正在运行，完成后另补其完整日志及准确结果。当前归档不提前标其通过；非作者实际SDK/产品增量复核也独立记录。

依赖/SDK版本与官方原包、严格schema、取消/UNKNOWN/原件保护和原始失败均保留。真实GitHub、模型、私有业务与设备采用未执行。PM仍保管原工作树和所有未重复归档的可再生现场。

记录复核补充：早期进度只提到当时关注的3条issue121，完整中断日志实际有8条，均已保留并在baseline-eight-failures-clarification中逐条列明；592本轮完整日志中这8例已逐条报告PASS，但完整check尚未结束，不把它写成全量PASS或倒推旧失败原因。
