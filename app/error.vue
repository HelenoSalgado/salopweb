<template>
  <NuxtLayout>
    <div class="page-error">
      <h2 style="display: inline-flex; align-items: center; column-gap: 1rem;">
        <LazyIconsFrown /> <span>Erro {{ error?.statusCode }}</span>
      </h2>
      <p>{{ errorMessage }}</p>
      <NuxtLink to="/blog" @click="handleClearError">Ver Posts</NuxtLink>
    </div>
  </NuxtLayout>
</template>

<script setup lang="ts">
import type { NuxtError } from '#app';

const { error = undefined } = defineProps<{
  error?: NuxtError;
}>();

const errorMessage = computed(() => {
  const data = error?.data as { message?: string } | undefined;
  return data?.message || error?.message || 'Ocorreu um erro inesperado.';
});

const handleClearError = () => {
  clearError({ redirect: '/blog' });
};

// Define o template do título e outros atributos globais do <head>
useHead({
  titleTemplate: (titleChunk) => {
    // Se a página fornecer um título, anexa o nome do site.
    // Senão, usa o título padrão.
    return titleChunk ? `Heleno Salgado | ${titleChunk}` : 'Heleno Salgado - Tecnologia, Teologia e Literatura';
  },
  htmlAttrs: {
    lang: 'pt-BR'
  },
  link: [
    { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
    { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    { rel: "apple-touch-icon", href: "/apple-touch-icon.png" }
  ],
  script: [
    {
      textContent: `(function() {
        try {
          const savedTheme = localStorage.getItem('color-theme') || 'dark';
          const isDark = savedTheme === 'dark' || (savedTheme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
          document.documentElement.classList.toggle('dark', isDark);
        } catch (e) {}
      })();`
    },
  ]
});
</script>

<style scoped>
.page-error {
  width: fit-content;
  min-height: calc(100vh - 250px);
  display: flex;
  flex-direction: column;
  justify-content: center;
  margin: auto;


  & h2 {
    margin: 0;

    & svg{
      width: 50px;
      height: 50px;
    }
  }

  & a {
    display: inline-block;
    padding: .5rem 1rem;
    background-color: var(--color-primary);
    color: var(--color-primary-button-text);
    border: 1px solid var(--color-primary-button-border);
    border-radius: 4px;
    font-size: 1rem;
    text-decoration: none;
    cursor: pointer;
    transition: background-color 0.3s ease;
    width: fit-content;

    &:hover {
      background-color: var(--color-primary-hover);
    }

  }
}
</style>
