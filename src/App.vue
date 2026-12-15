<template>
  <main class="app">
    <!-- The key rebuilds the page when the address changes to another museum. -->
    <RouterView v-slot="{ Component, route }">
      <component :is="Component" :key="route.params.slug ?? route.name" />
    </RouterView>
  </main>
</template>
