import React, { useState, useRef, useEffect } from "react";
import { ScrollView, Text, TextInput, Button, Alert, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import Storage from "@react-native-async-storage/async-storage";
import { validar, escanear } from "../shared/reglas";
const base = process.env.EXPO_PUBLIC_API || "http://10.0.2.2:3000/api";
const key = process.env.EXPO_PUBLIC_OPERATOR || "oper14";
async function request(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const r = await fetch(base + "/" + path, {
      signal: controller.signal,
      method: body ? "POST" : "GET",
      headers: { "X-Key": key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    if (!r.ok)
      throw Object.assign(new Error(data.message), { status: r.status });
    return data;
  } finally {
    clearTimeout(timer);
  }
}
export default function App() {
  const [items, setItems] = useState([]),
    [msg, setMsg] = useState("Cargando…"),
    [pending, setPending] = useState(0);
  const [text, search] = useState(""),
    [counts, count] = useState({}),
    [qty, quantity] = useState("1");
  const [camera, show] = useState(false),
    [perm, ask] = useCameraPermissions();
  const queue = useRef([]),
    lock = useRef(false),
    ready = useRef(false),
    scanned = useRef(false);
  async function save(q) {
    await Storage.setItem("fifo", JSON.stringify(q));
    queue.current = q;
    setPending(q.length);
  }
  async function sync() {
    if (lock.current || !ready.current) return;
    lock.current = true;
    try {
      while (queue.current.length) {
        const m = queue.current[0];
        try {
          await request("movimientos", m);
        } catch (e) {
          if (![409, 422].includes(e.status)) throw e;
          Alert.alert(
            "Movimiento rechazado",
            m.sku +
              " · " +
              m.tipo +
              " × " +
              m.cantidad +
              "\n" +
              e.message +
              " Revise el inventario físico.",
          );
        }
        await save(queue.current.slice(1));
      }
      const data = await request("productos");
      setItems(data);
      await Storage.setItem("catalogo", JSON.stringify(data));
      setMsg("Sincronizado");
    } catch (e) {
      setMsg(
        e.status ? e.message : "Sin conexión · datos guardados en el equipo",
      );
    } finally {
      lock.current = false;
    }
  }
  useEffect(() => {
    async function init() {
      queue.current = JSON.parse((await Storage.getItem("fifo")) || "[]");
      setPending(queue.current.length);
      setItems(JSON.parse((await Storage.getItem("catalogo")) || "[]"));
      ready.current = true;
      sync();
    }
    init().catch(() => setMsg("No se pudo abrir la memoria local"));
    const t = setInterval(sync, 15000);
    return () => clearInterval(t);
  }, []);
  async function add(p, tipo) {
    if (lock.current)
      return Alert.alert(
        "Sincronización en curso",
        "Intente de nuevo en unos segundos.",
      );
    const cantidad =
      tipo === "Conteo" ? (counts[p.barras] ?? Number(qty)) : Number(qty);
    const saldo = queue.current
      .filter((m) => m.producto === p.id)
      .reduce(
        (s, m) =>
          s +
          (m.tipo === "Entrada"
            ? m.cantidad
            : m.tipo === "Conteo"
              ? 0
              : -m.cantidad),
        p.stockActual,
      );
    const err = validar(tipo, cantidad, saldo, p.lote);
    if (err || (!qty.trim() && counts[p.barras] == null))
      return Alert.alert(err || "Ingrese la cantidad");
    lock.current = true;
    try {
      await save([
        ...queue.current,
        {
          producto: p.id,
          sku: p.sku,
          lote: p.lote,
          cantidad,
          tipo,
          token: Date.now() + "-" + Math.random(),
        },
      ]);
      if (tipo === "Conteo")
        count((c) => {
          const next = { ...c };
          delete next[p.barras];
          return next;
        });
      setMsg("Registrado en cola");
    } catch {
      Alert.alert("No se pudo guardar");
    } finally {
      lock.current = false;
    }
    sync();
  }
  function scan({ data }) {
    if (scanned.current) return;
    scanned.current = true;
    show(false);
    if (!items.some((p) => p.barras === data))
      return Alert.alert("Código desconocido");
    count((c) => escanear(c, data));
    search(data);
  }
  return (
    <ScrollView
      style={{ backgroundColor: "#edf5f6" }}
      contentContainerStyle={{ padding: 18, paddingTop: 55, gap: 14 }}
    >
      <Text style={{ fontSize: 26, fontWeight: "bold", color: "#113549" }}>
        FarmaStock · Almacén
      </Text>
      <Text>
        {msg} · Pendientes: {pending}
      </Text>
      <Button title="Sincronizar" onPress={sync} color="#10655f" />
      <TextInput
        style={{ padding: 12, backgroundColor: "white" }}
        value={text}
        onChangeText={search}
        placeholder="Nombre, SKU o barras"
      />
      <Button
        title="Escanear para conteo"
        onPress={async () => {
          if (perm?.granted || (await ask()).granted) {
            scanned.current = false;
            show(true);
          } else Alert.alert("Habilite la cámara");
        }}
      />
      {camera && (
        <View>
          <CameraView style={{ height: 245 }} onBarcodeScanned={scan} />
          <Button title="Cerrar cámara" onPress={() => show(false)} />
        </View>
      )}
      <Text>Unidades por movimiento (el conteo usa primero las lecturas)</Text>
      <TextInput
        keyboardType="numeric"
        style={{ backgroundColor: "white", padding: 10 }}
        value={qty}
        onChangeText={quantity}
      />
      {items
        .filter((p) =>
          (p.nombre + p.sku + p.barras)
            .toLowerCase()
            .includes(text.toLowerCase()),
        )
        .map((p) => (
          <View
            key={p.id}
            style={{
              backgroundColor: "white",
              padding: 15,
              gap: 10,
              borderRadius: 12,
            }}
          >
            <Text style={{ fontWeight: "bold" }}>
              {p.nombre} · {p.sku}
            </Text>
            <Text>
              {p.lote} · Stock confirmado: {p.stockActual} · Lecturas:{" "}
              {counts[p.barras] || 0}
            </Text>
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
              {["Entrada", "Salida", "Merma", "Conteo"].map((t) => (
                <Button
                  key={t}
                  title={t}
                  color="#0b726b"
                  onPress={() => add(p, t)}
                />
              ))}
            </View>
          </View>
        ))}
    </ScrollView>
  );
}
