/**
 * Tests for the robot task renderer.
 */
import type { Shape } from 'bpmn-js/lib/model/Types';
import type EventBus from 'diagram-js/lib/core/EventBus';
import BaseRenderer from 'diagram-js/lib/draw/BaseRenderer';
import { append as svgAppend } from 'tiny-svg';

import RobotTaskRenderer from '../renderer';

describe('RobotTaskRenderer', () => {
  const makeEventBus = () => ({ on: jest.fn(), off: jest.fn() }) as never;

  it('extends BaseRenderer and draws the base task when a handler is present', () => {
    const taskHandler = jest.fn();
    const renderer = new RobotTaskRenderer(
      makeEventBus() as EventBus,
      { handlers: { 'bpmn:Task': taskHandler } } as never
    );
    const parent = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const shape = { id: 'robot-task' } as Shape;

    expect(renderer).toBeInstanceOf(BaseRenderer);
    renderer.drawShape(parent, shape);

    expect(taskHandler).toHaveBeenCalledWith(parent, shape);
    expect(svgAppend).toHaveBeenCalledWith(parent, expect.anything());
  });

  it('still draws the robot icon when the base task handler is unavailable', () => {
    const renderer = new RobotTaskRenderer(makeEventBus() as EventBus, { handlers: {} } as never);
    const parent = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    expect(() => renderer.drawShape(parent, { id: 'robot-task' } as Shape)).not.toThrow();
    expect(svgAppend).toHaveBeenCalledWith(parent, expect.anything());
  });
});
