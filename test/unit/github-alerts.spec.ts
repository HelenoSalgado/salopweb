import { describe, it, expect } from 'vitest';
import { parseMarkdown } from '@nuxtjs/mdc/runtime';
import { fromHast } from 'minimark/hast';
import { transformAlerts } from '../../transformers/github-alerts';

interface MinimarkBody {
  type: 'minimark';
  value: unknown[];
}

interface HastNode {
  type?: string;
  tag?: string;
  tagName?: string;
  value?: string;
  props?: Record<string, unknown>;
  children?: HastNode[];
}

describe('github-alerts transformer', () => {
  describe('Minimark format (plain text)', () => {
    it('converts [!NOTE] blockquote to callout with info type', () => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              '[!NOTE]\nEste é um aviso importante de nota.',
            ],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      const callout = result.value[0] as unknown[];
      expect(callout[0]).toBe('callout');
      expect(callout[1]).toEqual({ type: 'info' });
      expect(callout[2]).toEqual([
        'p',
        {},
        'Este é um aviso importante de nota.',
      ]);
    });

    it('converts [!TIP] to callout with idea type', () => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              '[!TIP] Dica rápida em uma linha.',
            ],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      const callout = result.value[0] as unknown[];
      expect(callout[0]).toBe('callout');
      expect(callout[1]).toEqual({ type: 'idea' });
      expect(callout[2]).toEqual([
        'p',
        {},
        'Dica rápida em uma linha.',
      ]);
    });

    it('converts [!IMPORTANT] to callout with star type', () => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              '[!IMPORTANT]\nInformação relevante.',
            ],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      const callout = result.value[0] as unknown[];
      expect(callout[0]).toBe('callout');
      expect(callout[1]).toEqual({ type: 'star' });
    });

    it('converts [!WARNING] and [!CAUTION] to callout with attention type', () => {
      const inputWarning = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              '[!WARNING]\nCuidado com isso.',
            ],
          ],
        ],
      };

      const inputCaution = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              '[!CAUTION]\nPerigo iminente.',
            ],
          ],
        ],
      };

      const resultWarning = transformAlerts(inputWarning) as MinimarkBody;
      const calloutWarning = resultWarning.value[0] as unknown[];
      expect(calloutWarning[0]).toBe('callout');
      expect(calloutWarning[1]).toEqual({ type: 'attention' });

      const resultCaution = transformAlerts(inputCaution) as MinimarkBody;
      const calloutCaution = resultCaution.value[0] as unknown[];
      expect(calloutCaution[0]).toBe('callout');
      expect(calloutCaution[1]).toEqual({ type: 'attention' });
    });

    it('handles [!NOTE] on isolated line followed by sibling elements', () => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              '[!NOTE]',
              'Texto na mesma tag p mas em outro nó de string',
            ],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      const callout = result.value[0] as unknown[];
      expect(callout[0]).toBe('callout');
      expect(callout[1]).toEqual({ type: 'info' });
      expect(callout[2]).toEqual([
        'p',
        {},
        'Texto na mesma tag p mas em outro nó de string',
      ]);
    });

    it('preserves regular blockquotes unchanged', () => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              'Esta é apenas uma citação comum de alguém famoso.',
            ],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      const blockquote = result.value[0] as unknown[];
      expect(blockquote[0]).toBe('blockquote');
      expect(blockquote[2]).toEqual([
        'p',
        {},
        'Esta é apenas uma citação comum de alguém famoso.',
      ]);
    });
  });

  describe('Minimark format (MDC span)', () => {
    it.each([
      ['!NOTE', 'info'],
      ['!note', 'info'],
      ['!TIP', 'idea'],
      ['!IMPORTANT', 'star'],
      ['!WARNING', 'attention'],
      ['!CAUTION', 'attention'],
    ])('converts MDC span %s multiline to callout %s', (marker, expectedType) => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              ['span', {}, marker],
              '\nConteúdo do alerta.',
            ],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      expect(result.value[0]).toEqual([
        'callout',
        { type: expectedType },
        ['p', {}, 'Conteúdo do alerta.'],
      ]);
    });

    it('handles single-line MDC span alert', () => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              ['span', {}, '!TIP'],
              ' Dica rápida em uma linha.',
            ],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      expect(result.value[0]).toEqual([
        'callout',
        { type: 'idea' },
        ['p', {}, 'Dica rápida em uma linha.'],
      ]);
    });

    it('drops empty first paragraph when separated by blank line', () => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            ['p', {}, ['span', {}, '!WARNING']],
            ['p', {}, 'Aviso em parágrafo separado.'],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      expect(result.value[0]).toEqual([
        'callout',
        { type: 'attention' },
        ['p', {}, 'Aviso em parágrafo separado.'],
      ]);
    });

    it('strips trailing-space hard break (<br>) after marker', () => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              ['span', {}, '!IMPORTANT'],
              ['br', {}],
              '\nQuebra forçada com espaços.',
            ],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      expect(result.value[0]).toEqual([
        'callout',
        { type: 'star' },
        ['p', {}, 'Quebra forçada com espaços.'],
      ]);
    });

    it('handles inline element immediately after marker (with or without space)', () => {
      const inputAdjacent = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              ['span', {}, '!CAUTION'],
              ['strong', {}, 'Bold'],
              ' start.',
            ],
          ],
        ],
      };

      const inputWithSpace = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            [
              'p',
              {},
              ['span', {}, '!NOTE'],
              ' ',
              ['strong', {}, 'Bold'],
              ' on same line.',
            ],
          ],
        ],
      };

      const resultAdjacent = transformAlerts(inputAdjacent) as MinimarkBody;
      expect(resultAdjacent.value[0]).toEqual([
        'callout',
        { type: 'attention' },
        ['p', {}, ['strong', {}, 'Bold'], ' start.'],
      ]);

      const resultWithSpace = transformAlerts(inputWithSpace) as MinimarkBody;
      expect(resultWithSpace.value[0]).toEqual([
        'callout',
        { type: 'info' },
        ['p', {}, ['strong', {}, 'Bold'], ' on same line.'],
      ]);
    });

    it('preserves list child after alert header', () => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            ['p', {}, ['span', {}, '!NOTE']],
            ['ul', {}, ['li', {}, 'item 1'], ['li', {}, 'item 2']],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      expect(result.value[0]).toEqual([
        'callout',
        { type: 'info' },
        ['ul', {}, ['li', {}, 'item 1'], ['li', {}, 'item 2']],
      ]);
    });

    it('transforms nested alert blockquotes recursively', () => {
      const input = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            ['p', {}, ['span', {}, '!NOTE']],
            [
              'blockquote',
              {},
              ['p', {}, ['span', {}, '!TIP'], '\nNested tip.'],
            ],
          ],
        ],
      };

      const result = transformAlerts(input) as MinimarkBody;
      expect(result.value[0]).toEqual([
        'callout',
        { type: 'info' },
        [
          'callout',
          { type: 'idea' },
          ['p', {}, 'Nested tip.'],
        ],
      ]);
    });

    it('keeps regular bracketed spans and malformed markers as blockquotes', () => {
      const regularSpan = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            ['p', {}, ['span', {}, 'not an alert'], '\nRegular quote.'],
          ],
        ],
      };
      const gluedText = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            ['p', {}, ['span', {}, '!NOTE'], 'foo'],
          ],
        ],
      };
      const styledSpan = {
        type: 'minimark',
        value: [
          [
            'blockquote',
            {},
            ['p', {}, ['span', { className: ['custom'] }, '!NOTE'], '\ntext'],
          ],
        ],
      };

      expect(((transformAlerts(regularSpan) as MinimarkBody).value[0] as unknown[])[0]).toBe('blockquote');
      expect(((transformAlerts(gluedText) as MinimarkBody).value[0] as unknown[])[0]).toBe('blockquote');
      expect(((transformAlerts(styledSpan) as MinimarkBody).value[0] as unknown[])[0]).toBe('blockquote');
    });
  });

  describe('HAST format', () => {
    it('converts blockquote element in HAST to callout', () => {
      const input = {
        type: 'root',
        children: [
          {
            type: 'element',
            tag: 'blockquote',
            props: {},
            children: [
              {
                type: 'element',
                tag: 'p',
                props: {},
                children: [
                  {
                    type: 'text',
                    value: '[!NOTE]\nAviso em formato HAST',
                  },
                ],
              },
            ],
          },
        ],
      };

      const result = transformAlerts(input) as HastNode;
      const firstChild = result.children![0]!;
      expect(firstChild.tag).toBe('callout');
      expect(firstChild.props).toEqual({ type: 'info' });
      expect(firstChild.children![0]!.children![0]!.value).toBe('Aviso em formato HAST');
    });

    it('converts MDC span multiline, blank-line paragraph, and hard break in HAST immutably', () => {
      const input = {
        type: 'root',
        children: [
          {
            type: 'element',
            tag: 'blockquote',
            props: {},
            children: [
              {
                type: 'element',
                tag: 'p',
                props: {},
                children: [
                  {
                    type: 'element',
                    tag: 'span',
                    props: {},
                    children: [{ type: 'text', value: '!NOTE' }],
                  },
                  { type: 'text', value: '\nTexto multiline.' },
                ],
              },
            ],
          },
          {
            type: 'element',
            tag: 'blockquote',
            props: {},
            children: [
              {
                type: 'element',
                tag: 'p',
                props: {},
                children: [
                  {
                    type: 'element',
                    tag: 'span',
                    props: {},
                    children: [{ type: 'text', value: '!WARNING' }],
                  },
                ],
              },
              {
                type: 'element',
                tag: 'p',
                props: {},
                children: [{ type: 'text', value: 'Segundo parágrafo.' }],
              },
            ],
          },
          {
            type: 'element',
            tag: 'blockquote',
            props: {},
            children: [
              {
                type: 'element',
                tag: 'p',
                props: {},
                children: [
                  {
                    type: 'element',
                    tag: 'span',
                    props: {},
                    children: [{ type: 'text', value: '!IMPORTANT' }],
                  },
                  { type: 'element', tag: 'br', props: {}, children: [] },
                  { type: 'text', value: '\nApós quebra.' },
                ],
              },
            ],
          },
        ],
      };

      const snapshot = JSON.stringify(input);
      const result = transformAlerts(input) as HastNode;

      // Immutability check: original HAST object must remain untouched
      expect(JSON.stringify(input)).toBe(snapshot);

      const noteNode = result.children![0]!;
      expect(noteNode.tag).toBe('callout');
      expect(noteNode.props).toEqual({ type: 'info' });
      expect(noteNode.children).toEqual([
        {
          type: 'element',
          tag: 'p',
          props: {},
          children: [{ type: 'text', value: 'Texto multiline.' }],
        },
      ]);

      const warningNode = result.children![1]!;
      expect(warningNode.tag).toBe('callout');
      expect(warningNode.props).toEqual({ type: 'attention' });
      expect(warningNode.children).toEqual([
        {
          type: 'element',
          tag: 'p',
          props: {},
          children: [{ type: 'text', value: 'Segundo parágrafo.' }],
        },
      ]);

      const importantNode = result.children![2]!;
      expect(importantNode.tag).toBe('callout');
      expect(importantNode.props).toEqual({ type: 'star' });
      expect(importantNode.children).toEqual([
        {
          type: 'element',
          tag: 'p',
          props: {},
          children: [{ type: 'text', value: 'Após quebra.' }],
        },
      ]);
    });

    it('keeps non-alert HAST blockquotes untouched', () => {
      const input = {
        type: 'root',
        children: [
          {
            type: 'element',
            tag: 'blockquote',
            props: {},
            children: [
              {
                type: 'element',
                tag: 'p',
                props: {},
                children: [
                  {
                    type: 'element',
                    tag: 'span',
                    props: {},
                    children: [{ type: 'text', value: '!NOTE' }],
                  },
                  { type: 'text', value: 'foo' },
                ],
              },
            ],
          },
          {
            type: 'element',
            tag: 'blockquote',
            props: {},
            children: [
              {
                type: 'element',
                tag: 'p',
                props: {},
                children: [
                  {
                    type: 'element',
                    tag: 'span',
                    props: { className: ['custom'] },
                    children: [{ type: 'text', value: '!NOTE' }],
                  },
                  { type: 'text', value: '\ntext' },
                ],
              },
            ],
          },
        ],
      };

      const result = transformAlerts(input) as HastNode;
      expect(result.children![0]!.tag).toBe('blockquote');
      expect(result.children![1]!.tag).toBe('blockquote');
    });
  });

  describe('@nuxtjs/mdc parser integration', () => {
    it.each([
      ['> [!NOTE]\n> Nota de teste.', 'info', 'Nota de teste.'],
      ['> [!WARNING]\n> Aviso de atenção.', 'attention', 'Aviso de atenção.'],
      ['> [!TIP]\n> Dica útil.', 'idea', 'Dica útil.'],
      ['> [!IMPORTANT]\n> Informação importante.', 'star', 'Informação importante.'],
      ['> [!CAUTION]\n> Cuidado redobrado.', 'attention', 'Cuidado redobrado.'],
      ['> [!NOTE]  \n> Com espaços finais.', 'info', 'Com espaços finais.'],
      ['> [!NOTE]\n>\n> Parágrafo separado.', 'info', 'Parágrafo separado.'],
    ])('transforms real parsed markdown (%s) for both HAST and Minimark', async (markdown, expectedType, expectedText) => {
      const parsed = await parseMarkdown(markdown);
      const minimark = fromHast(parsed.body);

      const transformedHast = transformAlerts(parsed.body) as HastNode;
      const hastCallout = transformedHast.children![0]!;
      expect(hastCallout.tag).toBe('callout');
      expect(hastCallout.props).toEqual({ type: expectedType });
      expect(JSON.stringify(hastCallout)).not.toContain('!NOTE');
      expect(JSON.stringify(hastCallout)).not.toContain('!WARNING');
      expect(JSON.stringify(hastCallout)).not.toContain('!TIP');
      expect(JSON.stringify(hastCallout)).not.toContain('!IMPORTANT');
      expect(JSON.stringify(hastCallout)).not.toContain('!CAUTION');
      expect(JSON.stringify(hastCallout)).toContain(expectedText);

      const transformedMinimark = transformAlerts(minimark) as MinimarkBody;
      const minimarkCallout = transformedMinimark.value[0] as unknown[];
      expect(minimarkCallout[0]).toBe('callout');
      expect(minimarkCallout[1]).toEqual({ type: expectedType });
      expect(minimarkCallout[2]).toEqual(['p', {}, expectedText]);
    });

    it('preserves non-alert markdown blockquotes across both HAST and Minimark', async () => {
      for (const markdown of ['> [not an alert]\n> Regular quote.', '> [!NOTE]foo']) {
        const parsed = await parseMarkdown(markdown);
        const minimark = fromHast(parsed.body);

        const transformedHast = transformAlerts(parsed.body) as HastNode;
        expect(transformedHast.children![0]!.tag).toBe('blockquote');

        const transformedMinimark = transformAlerts(minimark) as MinimarkBody;
        expect((transformedMinimark.value[0] as unknown[])[0]).toBe('blockquote');
      }
    });
  });
});
