import { tap, untap } from '#console/kernel/net/tap.ts';
import type { GameNetwork } from '#console/kernel/game/network.ts';
import { redactPacket } from '#console/kernel/net/redaction.ts';
import { NETWORK_TAP_OWNER } from '../keys.ts';
import type { ReplayTap } from '../adapters/replay-tap.ts';

type NetworkView = Pick<GameNetwork, 'connectionPrototype' | 'receiveMethodName' | 'digits' | 'typeName'>;

export function createNetworkCapture(network: NetworkView, replayTap: ReplayTap) {
  const connectionNumbers = new WeakMap<object, number>();
  let tapped: object | null = null;
  let connections = 0;

  const numberOf = (connection: unknown): number => {
    if (typeof connection !== 'object' || connection === null) return 0;
    let number = connectionNumbers.get(connection);
    if (number === undefined) {
      number = ++connections;
      connectionNumbers.set(connection, number);
    }
    return number;
  };

  function received(this: unknown, ...args: unknown[]): void {
    const [text] = args;
    if (typeof text !== 'string') return;
    replayTap.message(numberOf(this), redactPacket(text, network.digits(), (type) => network.typeName(type)));
  }

  function start(): boolean {
    const prototype = network.connectionPrototype();
    if (!prototype) return false;
    tapped = prototype;
    tap(prototype, network.receiveMethodName(), NETWORK_TAP_OWNER, received);
    return true;
  }

  function stop(): void {
    if (tapped) untap(tapped, network.receiveMethodName(), NETWORK_TAP_OWNER);
    tapped = null;
  }

  return Object.freeze({ start, stop, isCapturing: () => tapped !== null });
}
