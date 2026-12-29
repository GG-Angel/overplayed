import { useReducedMotion } from "framer-motion";
import { Bodies, Body, Composite, Engine, Events, Runner } from "matter-js";
import { useEffect, useRef } from "react";

// layout, in pixels
const NAVBAR_HEIGHT = 64;
const MESSAGE_SIZE = { width: 540, height: 250 };

// card physics
const MAX_BODY_SCALE = 0.7;
const SCREEN_FILL = 0.35; // share of the screen that all bodies may cover together
const FRICTION_AIR = 0.06; // share of its speed that a card loses each step
const MAX_TILT = 1; // radians
const MAX_SPIN = 0.06; // radians per step

// timing
const MAX_THROW_INTERVAL_MS = 110;
const MAX_THROWING_MS = 2400;
const STEP_MS = 1000 / 60;
const MAX_STEPS = 900;

interface Size {
  width: number;
  height: number;
}

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

const randomAround = (max: number) => randomBetween(-max, max);

const distanceToEdge = (angle: number, { width, height }: Size) =>
  Math.min(width / 2 / Math.abs(Math.cos(angle)), height / 2 / Math.abs(Math.sin(angle)));

const getBodySize = (card: Size, screen: Size, count: number): Size => {
  const fittingScale = Math.sqrt(
    (SCREEN_FILL * screen.width * screen.height) / (count * card.width * card.height)
  );
  const scale = Math.min(MAX_BODY_SCALE, fittingScale);

  return { width: card.width * scale, height: card.height * scale };
};

const createDiscardScene = (card: Size, count: number) => {
  const screen = { width: window.innerWidth, height: window.innerHeight };
  const messageCenter = { x: screen.width / 2, y: (screen.height + NAVBAR_HEIGHT) / 2 };
  const bodySize = getBodySize(card, screen, count);

  // zones are centered on the message and limit where the center of a card can rest
  const clearZone = {
    width: MESSAGE_SIZE.width + card.width,
    height: MESSAGE_SIZE.height + card.height,
  };
  const belowNavbarZone = {
    width: screen.width,
    height: screen.height - NAVBAR_HEIGHT - card.height,
  };
  const startDistance = Math.hypot(screen.width, screen.height) / 2 + card.height;

  const pickRestDistance = (angle: number) => {
    const isAboveMessage = Math.sin(angle) < 0; // y points down
    const nearest = distanceToEdge(angle, clearZone);
    const farthest = distanceToEdge(angle, isAboveMessage ? belowNavbarZone : screen);

    // on short screens the clear zone can reach past the outer zone
    return randomBetween(nearest, Math.max(nearest, farthest));
  };

  const createThrownCard = () => {
    // aim through a random point on the screen, so wider sides get more cards
    const angle = Math.atan2(randomAround(screen.height), randomAround(screen.width));
    const outward = { x: Math.cos(angle), y: Math.sin(angle) };

    // air friction stops a card after about speed / FRICTION_AIR pixels
    const speed = (startDistance - pickRestDistance(angle)) * FRICTION_AIR;

    const body = Bodies.rectangle(
      messageCenter.x + outward.x * startDistance,
      messageCenter.y + outward.y * startDistance,
      bodySize.width,
      bodySize.height,
      { angle: randomAround(MAX_TILT), frictionAir: FRICTION_AIR }
    );
    Body.setVelocity(body, { x: -outward.x * speed, y: -outward.y * speed });
    Body.setAngularVelocity(body, randomAround(MAX_SPIN));
    return body;
  };

  // an invisible block that keeps bumped cards off the message
  const messageBlock = Bodies.rectangle(
    messageCenter.x,
    messageCenter.y,
    clearZone.width - bodySize.width,
    clearZone.height - bodySize.height,
    { isStatic: true }
  );

  const engine = Engine.create({ enableSleeping: true, gravity: { scale: 0 } });
  Composite.add(engine.world, messageBlock);

  return { engine, bodies: Array.from({ length: count }, createThrownCard) };
};

const useDiscardAnimation = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }
    const cards = [...containerRef.current.querySelectorAll<HTMLElement>(":scope > *")];
    if (cards.length === 0) {
      return;
    }

    const cardSize = { width: cards[0].offsetWidth, height: cards[0].offsetHeight };
    const { engine, bodies } = createDiscardScene(cardSize, cards.length);
    const throwInterval = Math.min(MAX_THROW_INTERVAL_MS, MAX_THROWING_MS / cards.length);
    let numThrown = 0;

    // a body starts moving once it is added to the world
    const throwDueCards = () => {
      while (numThrown < bodies.length && engine.timing.timestamp >= numThrown * throwInterval) {
        Composite.add(engine.world, bodies[numThrown]);
        numThrown++;
      }
    };

    const hasSettled = () => numThrown === bodies.length && bodies.every((body) => body.isSleeping);

    // write styles directly to avoid a React render on every frame
    const moveCardsToBodies = () => {
      bodies.forEach(({ position, angle }, i) => {
        const left = position.x - cardSize.width / 2;
        const top = position.y - cardSize.height / 2;
        cards[i].style.transform = `translate(${left}px, ${top}px) rotate(${angle}rad)`;
      });
    };

    Events.on(engine, "beforeUpdate", throwDueCards);

    // skip straight to the settled pile
    if (reducedMotion) {
      for (let step = 0; step < MAX_STEPS && !hasSettled(); step++) {
        Engine.update(engine, STEP_MS);
      }
      moveCardsToBodies();
      return;
    }

    const runner = Runner.create();
    Events.on(engine, "afterUpdate", () => {
      moveCardsToBodies();
      if (hasSettled()) {
        Runner.stop(runner);
      }
    });

    moveCardsToBodies(); // start off screen, before the first frame
    Runner.run(runner, engine);

    return () => Runner.stop(runner);
  }, [reducedMotion]);

  return containerRef;
};

export default useDiscardAnimation;
