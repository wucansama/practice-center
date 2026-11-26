<template>
  <div class="notfound">
    <div class="notfound__card">
      <div class="notfound__code">404</div>
      <h1>页面走丢了</h1>
      <p>你访问的地址不存在，可能已被移除或输入有误。</p>
      <div class="notfound__actions">
        <el-button type="primary" @click="router.replace('/dashboard')">返回数据总览</el-button>
        <el-button @click="router.back()">返回上一页</el-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router';

const router = useRouter();
</script>

<style scoped>
.notfound {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 30px;
  background: radial-gradient(120% 100% at 50% 0%, #123f52 0%, #0b2431 55%, #05161f 100%);
}

.notfound__card {
  width: min(460px, 100%);
  padding: 44px 40px;
  text-align: center;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(8px);
}

.notfound__code {
  font-family: var(--pc-font-mono);
  font-size: 78px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -4px;
  background: linear-gradient(120deg, #43e2cc, #ffffff 70%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.notfound h1 {
  margin-top: 14px;
  font-size: 22px;
  color: #f2fbfd;
  font-weight: 650;
}

.notfound p {
  margin-top: 10px;
  font-size: 13px;
  color: #93b7c6;
  line-height: 1.7;
}

.notfound__actions {
  margin-top: 26px;
  display: flex;
  justify-content: center;
  gap: 10px;
}
</style>
