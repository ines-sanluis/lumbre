# Lumbre

**Projection mapping en el navegador.** El lienzo es lo que ve tu proyector. Pon vídeos, dibujos y efectos, y arrastra sus esquinas y mallas hasta que encajen en la pared, el árbol de Navidad o una piedra grabada.

[English version](README.md)

![Lumbre ajustando una malla, con varios efectos](docs/images/create.png)

Lumbre es un solo archivo HTML. No hay que instalar nada ni crear una cuenta, y tus fotos y vídeos se quedan en tu ordenador.

## Pruébalo

1. Descarga [`dist/lumbre.html`](dist/lumbre.html) y ábrelo con Chrome o Edge.
2. Pulsa **Abrir proyector**, arrastra la ventana nueva al proyector y haz clic dentro.

## Cómo funciona

1. **Añade algo**: un vídeo, una imagen, un efecto, un dibujo o una zona. Sale en la pared al momento, en el mismo sitio que en el lienzo.
2. **Muévelo** más o menos a su sitio.
3. **Ajústalo**: arrastra las cuatro esquinas mirando la pared y pasa a **Malla** para relieves y curvas. Puedes arrastrar los puntos en tu pantalla o directamente en la pared, y afinar con las flechas.
4. Pasa a **Función** para reproducirlo, cambiar de escena con las teclas numéricas o señalar algo con el puntero de luz (tecla `L`).

### Ver la pared en tu pantalla

**Foto de la pared** proyecta una rejilla numerada. Haz una foto que la contenga, aunque salga más pared, y arrastra cuatro números a sus esquinas. Lumbre recorta y endereza la foto a lo que cubre el proyector: lo que dibujes encima cae en su sitio. En superficies planas es exacto. En relieves, termina con la malla.

### Dibujar en la pared

Enciende **Luz blanca**, elige _Líneas_ o _A mano_ y dibuja en la ventana del proyector, encima del objeto real.

### Líneas que se dibujan

En la animación de una línea puedes elegir que se dibuje en bucle o **una vez y se quede**. En la función, **Empezar desde el principio** la dibuja de nuevo.

### Varios dibujos en un proyecto

**Añadir dibujo (JSON)** añade una copia guardada al proyecto abierto, como un grupo de capas. Cada uno se ajusta por separado.

## Consejos

- Configura el proyector como pantalla ampliada, no duplicada.
- No muevas el proyector después de empezar a ajustar.
- Ajusta primero las cuatro esquinas y usa la malla más pequeña que te sirva.
- El negro no proyecta luz. Usa colores vivos y apaga las luces.
- Usa vídeos `.mp4` (H.264).

La documentación para desarrollar está en inglés, en el [README principal](README.md) y en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Licencia

[MIT](LICENSE)
