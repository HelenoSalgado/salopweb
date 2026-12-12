import { defineTransformer } from '@nuxt/content';

const ALERT_TYPE_MAP: Record<string, string> = {
  note: 'info',
  tip: 'idea',
  important: 'star',
  warning: 'attention',
  caution: 'attention',
};

const ALERT_REGEX = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\r?\n|[ \t]+)?/i;

interface HastNode {
  type?: string;
  tag?: string;
  tagName?: string;
  value?: unknown;
  props?: Record<string, unknown>;
  children?: HastNode[];
}

/**
 * Transforma recursivamente nós blockquote com tags GitHub Alert (ex: [!NOTE])
 * no nó de componente callout do Nuxt Content.
 */
export const transformAlerts = (node: unknown): unknown => {
  if (!node) return node;

  // 1. Suporte a nós Minimark (arrays: [tag, props, ...children])
  if (Array.isArray(node)) {
    if (typeof node[0] === 'string') {
      const tag = node[0];
      const props = (node[1] ?? {}) as Record<string, unknown>;
      const children = node.slice(2);

      if (tag === 'blockquote' && children.length > 0) {
        const firstChild = children[0];

        if (Array.isArray(firstChild) && firstChild[0] === 'p') {
          const pProps = (firstChild[1] ?? {}) as Record<string, unknown>;
          const pChildren = firstChild.slice(2);

          if (pChildren.length > 0 && typeof pChildren[0] === 'string') {
            const firstText = pChildren[0];
            const match = firstText.match(ALERT_REGEX);

            if (match) {
              const alertKey = match[1].toLowerCase();
              const mappedType = ALERT_TYPE_MAP[alertKey] || 'info';
              const remainingText = firstText.slice(match[0].length);

              let newPChildren: unknown[];
              if (remainingText.length > 0) {
                newPChildren = [remainingText, ...pChildren.slice(1)];
              } else {
                newPChildren = pChildren.slice(1);
              }

              let newChildren: unknown[];
              if (newPChildren.length > 0) {
                const updatedFirstP = ['p', pProps, ...newPChildren];
                newChildren = [updatedFirstP, ...children.slice(1)];
              } else {
                newChildren = children.slice(1);
              }

              return [
                'callout',
                { type: mappedType },
                ...newChildren.map(transformAlerts),
              ];
            }
          }
        }
      }

      // Recursão nos filhos do nó Minimark
      return [tag, props, ...children.map(transformAlerts)];
    }

    return node.map(transformAlerts);
  }

  // 2. Suporte a nós HAST (objetos AST)
  if (typeof node === 'object' && node !== null) {
    const hastNode = node as HastNode;
    const isBlockquote = hastNode.tag === 'blockquote' || hastNode.tagName === 'blockquote';

    if (isBlockquote && Array.isArray(hastNode.children) && hastNode.children.length > 0) {
      const firstChild = hastNode.children[0];
      const isP = firstChild && (firstChild.tag === 'p' || firstChild.tagName === 'p');

      if (isP && Array.isArray(firstChild.children) && firstChild.children.length > 0) {
        const textNode = firstChild.children[0];

        if (textNode && textNode.type === 'text' && typeof textNode.value === 'string') {
          const match = textNode.value.match(ALERT_REGEX);

          if (match) {
            const alertKey = match[1].toLowerCase();
            const mappedType = ALERT_TYPE_MAP[alertKey] || 'info';
            const remaining = textNode.value.slice(match[0].length);

            if (remaining.length > 0) {
              textNode.value = remaining;
            } else {
              firstChild.children.shift();
              if (firstChild.children.length === 0) {
                hastNode.children.shift();
              }
            }

            const newNode: HastNode = {
              ...hastNode,
              tag: 'callout',
              props: { ...(hastNode.props || {}), type: mappedType },
              children: hastNode.children.map(child => transformAlerts(child) as HastNode),
            };

            if (hastNode.tagName) newNode.tagName = 'callout';
            return newNode;
          }
        }
      }
    }

    // Recursão genérica para objetos com value (como body Minimark: { type: 'minimark', value: [...] })
    if (Array.isArray(hastNode.value)) {
      return {
        ...hastNode,
        value: hastNode.value.map(transformAlerts),
      };
    }

    if (Array.isArray(hastNode.children)) {
      return {
        ...hastNode,
        children: hastNode.children.map(transformAlerts),
      };
    }

    return node;
  }

  return node;
};

export default defineTransformer({
  name: 'github-alerts',
  extensions: ['.md'],
  transform(file) {
    if (file.body) {
      file.body = transformAlerts(file.body);
    }
    return file;
  },
});
