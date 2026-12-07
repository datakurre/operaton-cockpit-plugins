import { is } from 'bpmn-js/lib/util/ModelUtil';
import type BpmnRenderer from 'bpmn-js/lib/draw/BpmnRenderer';
import type { Shape } from 'bpmn-js/lib/model/Types';
import type EventBus from 'diagram-js/lib/core/EventBus';
import BaseRenderer from 'diagram-js/lib/draw/BaseRenderer';
import { append as svgAppend, create as svgCreate } from 'tiny-svg';

import { RENDER_DELAY_MS } from '../utils/constants';

import Robot from './robot-framework.svg';

/** Renders a robot icon on service tasks whose IDs contain "robot". */
class RobotTaskRenderer extends BaseRenderer {
  static $inject = ['eventBus', 'bpmnRenderer'];

  private bpmnRenderer: BpmnRenderer;

  /**
   * Creates the renderer and subscribes it to BPMN shape-render events.
   * @param eventBus - The diagram event bus
   * @param bpmnRenderer - The BPMN renderer supplying the base task shape
   */
  constructor(eventBus: EventBus, bpmnRenderer: BpmnRenderer) {
    super(eventBus, RENDER_DELAY_MS);
    this.bpmnRenderer = bpmnRenderer;
  }

  /**
   * Whether the renderer handles the given BPMN shape.
   * @param element - The shape to inspect
   * @returns True for robot service tasks
   */
  canRender(element: Shape): boolean {
    return is(element, 'bpmn:ServiceTask') && /robot/i.exec(element.id) !== null;
  }

  /**
   * Draws the task shape and overlays the robot icon.
   * @param parent - The SVG parent
   * @param element - The BPMN shape
   * @returns The rendered icon element
   */
  drawShape(parent: SVGElement, element: Shape): SVGElement {
    const taskHandler = this.bpmnRenderer.handlers['bpmn:Task'];
    if (typeof taskHandler === 'function') {
      taskHandler(parent, element);
    }
    const gfx = svgCreate('image', {
      x: -1,
      y: -1,
      width: 32, // element.width,
      height: 32, //  element.height,
      href: Robot,
    }) as SVGElement;
    svgAppend(parent, gfx);
    return gfx;
  }
}

export default RobotTaskRenderer;
