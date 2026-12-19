"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CallType } from "@prisma/client";
import type { CallInfo } from "@/lib/socket-events";

export type CallPhase = "idle" | "outgoing" | "incoming" | "connecting" | "active";
export type RtcSignalDTO = { id: string; kind: "offer" | "answer" | "ice"; payload: unknown; createdAt: string };

/**
 * Mutual-consent WebRTC call hook (serverless PostgreSQL signaling).
 * Nothing touches camera/mic or creates an RTCPeerConnection until BOTH sides agreed:
 *  - callee: media starts only after clicking Accept
 *  - caller: media starts only after server confirms CallSession.state === "active"
 */
export function useCall(roomId: string) {
  const [phase, setPhase] = useState<CallPhase>("idle");
  const [type, setType] = useState<CallType>("AUDIO");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [notice, setNotice] = useState("");

  const pc = useRef<RTCPeerConnection | null>(null);
  const local = useRef<MediaStream | null>(null);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const processedSignals = useRef<Set<string>>(new Set());
  const offerSent = useRef(false);
  const typeRef = useRef<CallType>("AUDIO");
  const phaseRef = useRef<CallPhase>("idle");
  phaseRef.current = phase;

  const postCall = useCallback(
    (body: object) =>
      fetch(`/api/rooms/${roomId}/call`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    [roomId],
  );

  const cleanup = useCallback(() => {
    pc.current?.close();
    pc.current = null;
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    pendingIce.current = [];
    processedSignals.current.clear();
    offerSent.current = false;
    setLocalStream(null);
    setRemoteStream(null);
    setMuted(false);
    setCamOff(false);
    setPhase("idle");
  }, []);

  const getMedia = useCallback(async (t: CallType) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: t === "VIDEO" ? { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } : false,
    });
    local.current = stream;
    setLocalStream(stream);
    return stream;
  }, []);

  const buildPeer = useCallback(
    async (stream: MediaStream) => {
      let iceServers: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
      try {
        const r = await fetch("/api/ice");
        if (r.ok) iceServers = (await r.json()).iceServers;
      } catch {}
      const peer = new RTCPeerConnection({ iceServers });
      stream.getTracks().forEach((tr) => peer.addTrack(tr, stream));
      peer.onicecandidate = (ev) => {
        if (ev.candidate) {
          postCall({ action: "signal", kind: "ice", payload: ev.candidate.toJSON() }).catch(() => {});
        }
      };
      const remote = new MediaStream();
      peer.ontrack = (ev) => {
        ev.streams[0]?.getTracks().forEach((tr) => remote.addTrack(tr));
        if (!ev.streams[0]) remote.addTrack(ev.track);
        setRemoteStream(new MediaStream(remote.getTracks()));
      };
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === "connected") setPhase("active");
        if (peer.connectionState === "failed") {
          setNotice("Connection failed. Try again (a TURN server may be needed on mobile data).");
          postCall({ action: "end" }).catch(() => {});
          cleanup();
        }
      };
      pc.current = peer;
      return peer;
    },
    [postCall, cleanup],
  );

  /** Called by ChatRoom on every poll tick to synchronize call state & WebRTC signals. */
  const syncFromServer = useCallback(
    async (call: CallInfo, signals: RtcSignalDTO[]) => {
      if (!call) {
        if (phaseRef.current !== "idle") {
          setNotice(phaseRef.current === "outgoing" ? "Call ended / declined." : "Call ended.");
          cleanup();
        }
        return;
      }

      typeRef.current = call.type;
      setType(call.type);

      if (call.state === "ringing") {
        if (!call.fromMe && phaseRef.current === "idle") {
          setNotice("");
          setPhase("incoming");
        } else if (call.fromMe && phaseRef.current === "idle") {
          setPhase("outgoing");
        }
        return;
      }

      // call.state === "active" — both sides explicitly consented!
      if (call.fromMe && !offerSent.current && !pc.current) {
        offerSent.current = true;
        setPhase("connecting");
        try {
          const stream = await getMedia(call.type);
          const peer = await buildPeer(stream);
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          await postCall({ action: "signal", kind: "offer", payload: offer });
        } catch {
          setNotice("Couldn't access your microphone/camera.");
          await postCall({ action: "end" }).catch(() => {});
          cleanup();
          return;
        }
      }

      // Process any new signals
      for (const sig of signals) {
        if (processedSignals.current.has(sig.id)) continue;
        processedSignals.current.add(sig.id);
        const peer = pc.current;
        if (!peer) continue;

        if (sig.kind === "offer") {
          await peer.setRemoteDescription(sig.payload as RTCSessionDescriptionInit).catch(() => {});
          for (const c of pendingIce.current) await peer.addIceCandidate(c).catch(() => {});
          pendingIce.current = [];
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          await postCall({ action: "signal", kind: "answer", payload: answer });
        } else if (sig.kind === "answer") {
          await peer.setRemoteDescription(sig.payload as RTCSessionDescriptionInit).catch(() => {});
          for (const c of pendingIce.current) await peer.addIceCandidate(c).catch(() => {});
          pendingIce.current = [];
        } else if (sig.kind === "ice") {
          const cand = sig.payload as RTCIceCandidateInit;
          if (peer.remoteDescription) await peer.addIceCandidate(cand).catch(() => {});
          else pendingIce.current.push(cand);
        }
      }
    },
    [buildPeer, cleanup, getMedia, postCall],
  );

  useEffect(() => {
    return () => {
      if (phaseRef.current !== "idle") {
        fetch(`/api/rooms/${roomId}/call`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "end" }),
          keepalive: true,
        }).catch(() => {});
      }
      cleanup();
    };
  }, [roomId, cleanup]);

  const request = useCallback(
    async (t: CallType) => {
      setNotice("");
      typeRef.current = t;
      setType(t);
      const res = await postCall({ action: "request", type: t });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setNotice(data.error ?? "Couldn't start the call.");
      else setPhase("outgoing");
    },
    [postCall],
  );

  const accept = useCallback(async () => {
    try {
      const stream = await getMedia(typeRef.current);
      await buildPeer(stream);
      setPhase("connecting");
      const res = await postCall({ action: "accept" });
      if (!res.ok) {
        setNotice("Call is no longer available.");
        cleanup();
      }
    } catch {
      setNotice("Couldn't access your microphone/camera — call declined.");
      await postCall({ action: "decline" }).catch(() => {});
      cleanup();
    }
  }, [buildPeer, cleanup, getMedia, postCall]);

  const decline = useCallback(async () => {
    await postCall({ action: "decline" }).catch(() => {});
    cleanup();
  }, [cleanup, postCall]);

  const end = useCallback(async () => {
    await postCall({ action: "end" }).catch(() => {});
    cleanup();
  }, [cleanup, postCall]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    local.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  }, [muted]);

  const toggleCam = useCallback(() => {
    const next = !camOff;
    local.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
    setCamOff(next);
  }, [camOff]);

  return {
    phase,
    type,
    localStream,
    remoteStream,
    muted,
    camOff,
    notice,
    setNotice,
    request,
    accept,
    decline,
    end,
    toggleMute,
    toggleCam,
    syncFromServer,
  };
}
