'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {similarTasks}=require('../../src/lite/core.js');
const task=(title,props={})=>({'任务标题':title,...props});

test('相似任务允许短语换序和部分匹配，排除回收站和过短输入',()=>{
 const a=task('天津合同跟进'),b=task('天津合同（续签）');
 const rows=[b,a,task('跟进天津合同',{回收站:true}),task('报销差旅费')];
 assert.deepEqual(similarTasks(rows,'跟进 天津合同'),[a,b]);
 assert.deepEqual(similarTasks(rows,'天津'),[b,a]);
 assert.deepEqual(similarTasks(rows,'天'),[]);
 assert.deepEqual(similarTasks(rows,'  ！'),[]);
});

test('活跃任务优先，同等匹配时优先当前归属，最多三条',()=>{
 const done=task('ABC周报',{任务状态:'完成'}),work=task('ABC周报',{任务归属:'工作'}),other=task('ABC周报');
 assert.deepEqual(similarTasks([done,other,work],'ａｂｃ周报','工作'),[work,other,done]);
 assert.deepEqual(similarTasks([done,other,work,work],'周报'),[other,work,work]);
});
