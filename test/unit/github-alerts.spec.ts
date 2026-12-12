import { describe, it, expect } from 'vitest';
import { transformAlerts } from '../../transformers/github-alerts';

describe('github-alerts transformer', () => {
  describe('Minimark format', () => {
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
              '[!NOTE]\nEste é um aviso importante de nota.'
            ]
          ]
        ]
      };

      const result = transformAlerts(input);
      expect(result.value[0][0]).toBe('callout');
      expect(result.value[0][1]).toEqual({ type: 'info' });
      expect(result.value[0][2]).toEqual([
        'p',
        {},
        'Este é um aviso importante de nota.'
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
              '[!TIP] Dica rápida em uma linha.'
            ]
          ]
        ]
      };

      const result = transformAlerts(input);
      expect(result.value[0][0]).toBe('callout');
      expect(result.value[0][1]).toEqual({ type: 'idea' });
      expect(result.value[0][2]).toEqual([
        'p',
        {},
        'Dica rápida em uma linha.'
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
              '[!IMPORTANT]\nInformação relevante.'
            ]
          ]
        ]
      };

      const result = transformAlerts(input);
      expect(result.value[0][0]).toBe('callout');
      expect(result.value[0][1]).toEqual({ type: 'star' });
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
              '[!WARNING]\nCuidado com isso.'
            ]
          ]
        ]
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
              '[!CAUTION]\nPerigo iminente.'
            ]
          ]
        ]
      };

      const resultWarning = transformAlerts(inputWarning);
      expect(resultWarning.value[0][0]).toBe('callout');
      expect(resultWarning.value[0][1]).toEqual({ type: 'attention' });

      const resultCaution = transformAlerts(inputCaution);
      expect(resultCaution.value[0][0]).toBe('callout');
      expect(resultCaution.value[0][1]).toEqual({ type: 'attention' });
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
              'Texto na mesma tag p mas em outro nó de string'
            ]
          ]
        ]
      };

      const result = transformAlerts(input);
      expect(result.value[0][0]).toBe('callout');
      expect(result.value[0][1]).toEqual({ type: 'info' });
      expect(result.value[0][2]).toEqual([
        'p',
        {},
        'Texto na mesma tag p mas em outro nó de string'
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
              'Esta é apenas uma citação comum de alguém famoso.'
            ]
          ]
        ]
      };

      const result = transformAlerts(input);
      expect(result.value[0][0]).toBe('blockquote');
      expect(result.value[0][2]).toEqual([
        'p',
        {},
        'Esta é apenas uma citação comum de alguém famoso.'
      ]);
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
                    value: '[!NOTE]\nAviso em formato HAST'
                  }
                ]
              }
            ]
          }
        ]
      };

      const result = transformAlerts(input);
      const firstChild = result.children[0];
      expect(firstChild.tag).toBe('callout');
      expect(firstChild.props).toEqual({ type: 'info' });
      expect(firstChild.children[0].children[0].value).toBe('Aviso em formato HAST');
    });
  });
});
