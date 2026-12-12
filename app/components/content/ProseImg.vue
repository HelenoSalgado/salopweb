<template>
  <figure v-if="caption" class="prose-figure">
    <NuxtImg
      :src="src"
      :alt="alt || 'Image'"
      :title="title"
      :width="width || 900"
      :height="height"
      :modifiers="{
        width: 900,
        format: 'webp'
      }"
      loading="lazy"
      densities="x1 x2"
    />
    <figcaption class="prose-caption">{{ caption }}</figcaption>
  </figure>
  <NuxtImg
    v-else
    :src="src"
    :alt="alt || 'Image'"
    :title="title"
    :width="width || 900"
    :height="height"
    :modifiers="{
      width: 900,
      format: 'webp'
    }"
    loading="lazy"
    densities="x1 x2"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue';

interface Props {
  src: string;
  alt?: string;
  title?: string;
  width?: string | number;
  height?: string | number;
}

const props = withDefaults(defineProps<Props>(), {
  alt: 'Image',
  title: undefined,
  width: 900,
  height: undefined
});

const caption = computed(() => {
  if (!props.alt) return '';
  const trimmed = props.alt.trim();
  if (!trimmed || trimmed.toLowerCase() === 'image') return '';
  return trimmed;
});
</script>
