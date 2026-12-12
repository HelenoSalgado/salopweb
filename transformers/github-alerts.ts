import { defineTransformer } from '@nuxt/content';

const ALERT_TYPE_MAP: Record<string, string> = {
  note: 'info',
  tip: 'idea',
  important: 'star',
  warning: 'attention',
  caution: 'attention',
};

const SPAN_ALERT_REGEX = /^!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)$/i;
const TEXT_ALERT_REGEX = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:(?:\r?\n|[ \t]+)|$)/i;
const LEADING_SEPARATOR_REGEX = /^(?:\r?\n|[ \t]+)/;

interface HastNode {
  type?: string;
  tag?: string;
  tagName?: string;
  value?: unknown;
  props?: Record<string, unknown>;
  children?: HastNode[];
}

interface ExtractedAlert<T> {
  type: string;
  remainingChildren: T[];
}

const resolveAlertType = (rawType: string): string => {
  return ALERT_TYPE_MAP[rawType.toLowerCase()] || 'info';
};

const hasEmptyProps = (props: unknown): boolean => {
  if (!props) return true;
  return typeof props === 'object' && Object.keys(props as Record<string, unknown>).length === 0;
};

const isMinimarkBr = (node: unknown): boolean => {
  return Array.isArray(node) && node[0] === 'br';
};

const stripLeadingMinimarkSeparators = (nodes: unknown[]): unknown[] => {
  let index = 0;
  while (index < nodes.length && isMinimarkBr(nodes[index])) {
    index += 1;
  }

  if (index < nodes.length && typeof nodes[index] === 'string') {
    const trimmed = (nodes[index] as string).replace(LEADING_SEPARATOR_REGEX, '');
    if (trimmed.length === 0) {
      return nodes.slice(index + 1);
    }
    return [trimmed, ...nodes.slice(index + 1)];
  }

  return nodes.slice(index);
};

const extractAlertFromMinimarkParagraph = (pChildren: unknown[]): ExtractedAlert<unknown> | null => {
  if (pChildren.length === 0) return null;

  const first = pChildren[0];

  // Case 1: MDC inline span produced by @nuxtjs/mdc for `[!TYPE]`
  if (
    Array.isArray(first)
    && first[0] === 'span'
    && hasEmptyProps(first[1])
    && first.length === 3
    && typeof first[2] === 'string'
  ) {
    const match = SPAN_ALERT_REGEX.exec(first[2]);
    if (match) {
      const rest = pChildren.slice(1);
      if (
        rest.length > 0
        && typeof rest[0] === 'string'
        && rest[0].length > 0
        && !LEADING_SEPARATOR_REGEX.test(rest[0])
      ) {
        return null;
      }

      return {
        type: resolveAlertType(match[1]!),
        remainingChildren: stripLeadingMinimarkSeparators(rest),
      };
    }
  }

  // Case 2: Plain text `[!TYPE]` marker
  if (typeof first === 'string') {
    const match = TEXT_ALERT_REGEX.exec(first);
    if (match) {
      const remainingText = first.slice(match[0].length);
      const rest = pChildren.slice(1);
      const remainingChildren = remainingText.length > 0
        ? [remainingText, ...rest]
        : stripLeadingMinimarkSeparators(rest);

      return {
        type: resolveAlertType(match[1]!),
        remainingChildren,
      };
    }
  }

  return null;
};

const getHastTag = (node: HastNode): string | undefined => {
  return node.tag ?? node.tagName;
};

const isHastText = (node: unknown): node is HastNode & { value: string } => {
  return (
    typeof node === 'object'
    && node !== null
    && (node as HastNode).type === 'text'
    && typeof (node as HastNode).value === 'string'
  );
};

const stripLeadingHastSeparators = (nodes: HastNode[]): HastNode[] => {
  let index = 0;
  while (index < nodes.length && nodes[index] && getHastTag(nodes[index]!) === 'br') {
    index += 1;
  }

  const next = nodes[index];
  if (next && isHastText(next)) {
    const trimmed = next.value.replace(LEADING_SEPARATOR_REGEX, '');
    if (trimmed.length === 0) {
      return nodes.slice(index + 1);
    }
    return [{ ...next, value: trimmed }, ...nodes.slice(index + 1)];
  }

  return nodes.slice(index);
};

const extractAlertFromHastParagraph = (pChildren: HastNode[]): ExtractedAlert<HastNode> | null => {
  if (pChildren.length === 0) return null;

  const first = pChildren[0];
  if (!first) return null;

  // Case 1: MDC inline span element produced by @nuxtjs/mdc for `[!TYPE]`
  if (
    getHastTag(first) === 'span'
    && hasEmptyProps(first.props)
    && Array.isArray(first.children)
    && first.children.length === 1
    && isHastText(first.children[0])
  ) {
    const match = SPAN_ALERT_REGEX.exec(first.children[0].value);
    if (match) {
      const rest = pChildren.slice(1);
      const next = rest[0];
      if (next && isHastText(next) && next.value.length > 0 && !LEADING_SEPARATOR_REGEX.test(next.value)) {
        return null;
      }

      return {
        type: resolveAlertType(match[1]!),
        remainingChildren: stripLeadingHastSeparators(rest),
      };
    }
  }

  // Case 2: Plain text `[!TYPE]` marker
  if (isHastText(first)) {
    const match = TEXT_ALERT_REGEX.exec(first.value);
    if (match) {
      const remainingText = first.value.slice(match[0].length);
      const rest = pChildren.slice(1);
      const remainingChildren = remainingText.length > 0
        ? [{ ...first, value: remainingText }, ...rest]
        : stripLeadingHastSeparators(rest);

      return {
        type: resolveAlertType(match[1]!),
        remainingChildren,
      };
    }
  }

  return null;
};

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
          const extracted = extractAlertFromMinimarkParagraph(pChildren);

          if (extracted) {
            const restChildren = children.slice(1);
            const newChildren = extracted.remainingChildren.length > 0
              ? [['p', pProps, ...extracted.remainingChildren], ...restChildren]
              : restChildren;

            return [
              'callout',
              { type: extracted.type },
              ...newChildren.map(transformAlerts),
            ];
          }
        }
      }

      return [tag, props, ...children.map(transformAlerts)];
    }

    return node.map(transformAlerts);
  }

  // 2. Suporte a nós HAST (objetos AST)
  if (typeof node === 'object' && node !== null) {
    const hastNode = node as HastNode;

    if (getHastTag(hastNode) === 'blockquote' && Array.isArray(hastNode.children) && hastNode.children.length > 0) {
      const firstChild = hastNode.children[0];

      if (firstChild && getHastTag(firstChild) === 'p' && Array.isArray(firstChild.children) && firstChild.children.length > 0) {
        const extracted = extractAlertFromHastParagraph(firstChild.children);

        if (extracted) {
          const restChildren = hastNode.children.slice(1);
          const nextChildren = extracted.remainingChildren.length > 0
            ? [{ ...firstChild, children: extracted.remainingChildren }, ...restChildren]
            : restChildren;

          return {
            ...hastNode,
            tag: 'callout',
            ...(hastNode.tagName ? { tagName: 'callout' } : {}),
            props: { ...(hastNode.props || {}), type: extracted.type },
            children: nextChildren.map(child => transformAlerts(child) as HastNode),
          };
        }
      }
    }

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
