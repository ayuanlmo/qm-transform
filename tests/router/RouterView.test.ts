import {describe, expect, it} from 'vitest';
import RouterConfig from '../../src/router/Config';

describe('router configuration', () => {
    it('declares every route as a lazy component', () => {
        expect(RouterConfig.length).toBeGreaterThan(0);

        for (const route of RouterConfig) {
            expect(route.template).toHaveProperty('$$typeof', Symbol.for('react.lazy'));
        }
    });
});
