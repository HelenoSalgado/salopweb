import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setup, $fetch } from '@nuxt/test-utils';
import type { Categories } from '~~/server/types';

interface QueryBuilderMock {
  where: ReturnType<typeof vi.fn>;
  select: ReturnType<typeof vi.fn>;
  all: ReturnType<typeof vi.fn>;
}

const mockQueryBuilder: QueryBuilderMock = {
  where: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  all: vi.fn(),
};

vi.mock('@nuxt/content/server', () => ({
  queryCollection: vi.fn(() => mockQueryBuilder),
}));

describe('GET /api/categories', async () => {
  await setup({ server: true });

  beforeEach(() => {
    vi.clearAllMocks();
    mockQueryBuilder.all.mockResolvedValue([
      { categories: ['Tecnologia', 'Filosofia'], slugified_categories: ['tecnologia', 'filosofia'] },
      { categories: ['Filosofia'], slugified_categories: ['filosofia'] },
    ]);
  });

  it('should filter only published posts and return sorted unique categories', async () => {
    const response = await $fetch<Categories>('/api/categories');

    expect(mockQueryBuilder.where).toHaveBeenCalledWith('published', '=', true);
    expect(response).toEqual({
      categories: ['Filosofia', 'Tecnologia'],
      slugified_categories: ['filosofia', 'tecnologia'],
    });
  });

  it('should return empty arrays when there are no published posts', async () => {
    mockQueryBuilder.all.mockResolvedValue([]);

    const response = await $fetch<Categories>('/api/categories');

    expect(mockQueryBuilder.where).toHaveBeenCalledWith('published', '=', true);
    expect(response).toEqual({
      categories: [],
      slugified_categories: [],
    });
  });
});
