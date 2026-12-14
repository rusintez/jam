import type { Point } from "../model";
import {
  computeConnectorGeometry,
  type BoxOf,
  type IConnectorState,
} from "./connector-geometry";

const labelSamples = (state: IConnectorState, id: string, boxOf: BoxOf) =>
  computeConnectorGeometry(state, id, boxOf)?.samples ?? [];

export const connectorLabelPointFor = (
  state: IConnectorState,
  id: string,
  boxOf: BoxOf,
  at = 0.5,
) => {
  const samples = labelSamples(state, id, boxOf);
  if (samples.length < 2) return null;
  const lengths = samples
    .slice(1)
    .map((point, index) =>
      Math.hypot(point.x - samples[index].x, point.y - samples[index].y),
    );
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (total <= 0.001) return samples[0];
  const target = Math.min(0.95, Math.max(0.05, at)) * total;
  return sampleAtDistance(samples, lengths, target);
};

const sampleAtDistance = (
  samples: Point[],
  lengths: number[],
  start: number,
) => {
  let target = start;
  for (let index = 0; index < lengths.length; index += 1) {
    if (target <= lengths[index]) {
      const u = lengths[index] ? target / lengths[index] : 0;
      return {
        x: samples[index].x + (samples[index + 1].x - samples[index].x) * u,
        y: samples[index].y + (samples[index + 1].y - samples[index].y) * u,
      };
    }
    target -= lengths[index];
  }
  return samples[samples.length - 1];
};

const nearestSample = (samples: Point[], point: Point) => {
  let travelled = 0;
  let total = 0;
  let best = { distance: Infinity, at: 0.5 };
  for (let index = 0; index < samples.length - 1; index += 1) {
    const a = samples[index];
    const b = samples[index + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length <= 0.001) continue;
    const u = Math.max(
      0,
      Math.min(
        1,
        ((point.x - a.x) * dx + (point.y - a.y) * dy) / (length * length),
      ),
    );
    const x = a.x + dx * u;
    const y = a.y + dy * u;
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < best.distance)
      best = { distance, at: travelled + length * u };
    travelled += length;
    total += length;
  }
  return { best, total };
};

export const connectorLabelPositionFor = (
  state: IConnectorState,
  id: string,
  point: Point,
  boxOf: BoxOf,
) => {
  const samples = labelSamples(state, id, boxOf);
  if (samples.length < 2) return null;
  const { best, total } = nearestSample(samples, point);
  if (total <= 0.001) return 0.5;
  return Math.min(0.95, Math.max(0.05, best.at / total));
};
