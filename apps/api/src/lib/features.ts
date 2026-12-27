import { FEATURES, hasFeature, type Feature } from '@exact/shared';

export const features = (plan: number) => Object.fromEntries((Object.keys(FEATURES) as Feature[]).map((f) => [f, hasFeature(plan, f)])) as Record<Feature, boolean>;
