import {disconnectBank, RequestError, signIn, signOut, startBankConnection} from '../api';
import {forgetOwnerKey, keepOwnerKey} from '../owner';
import {forgetCachedOwnerData} from '../ownerCache';
import {messageOf} from '../text';
import type {Connection} from '../types';
import type {DataContext} from './model';

/** The banks connected or not, and the owner coming in or leaving. */
export function useAccessActions({setNotice, setBusy, loadOwner}: DataContext) {
  async function connect(bank?: {name: string; country: string}) {
    setBusy('connect');
    try {
      window.location.assign(await startBankConnection(bank));
    } catch (error) {
      setNotice({tone: 'error', text: messageOf(error)});
      setBusy(null);
    }
  }

  async function enterOwnerKey() {
    const key = window.prompt('Owner key')?.trim();
    if (!key) return;
    try {
      await signIn(key);
      window.location.reload();
    } catch (error) {
      // Cookies blocked: the key can still wait in the page's storage, the start signs in again with it.
      if (!(error instanceof RequestError) && keepOwnerKey(key)) window.location.reload();
      else setNotice({tone: 'error', text: messageOf(error)});
    }
  }

  async function leaveOwnerView() {
    await signOut().catch(() => undefined);
    forgetOwnerKey();
    await forgetCachedOwnerData();
    window.location.reload();
  }

  async function disconnect(connection: Connection) {
    if (!window.confirm(`End the access to ${connection.bank}? The payments synced so far stay.`)) return;
    try {
      await disconnectBank(connection.id);
      await loadOwner();
    } catch (error) {
      setNotice({tone: 'error', text: messageOf(error)});
    }
  }

  return {connect, enterOwnerKey, leaveOwnerView, disconnect};
}
