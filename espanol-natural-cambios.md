# Cambios de `espanol-natural` respecto a `redactor-espanol-espana`

`espanol-natural` parte de `redactor-espanol-espana`, de Rodrigo Cabello y Unai Correa. Conserva su criterio editorial: prosa hilada, anglicismos del sector, títulos descriptivos y nada de eslóganes.

## Cambios, de más a menos importante

1. **Es mucho más ligera.** Pasa de unas 6.100 palabras en cinco archivos a unas 1.200 en uno. Hemos quitado lo que Claude ya hace bien sin que se lo pidan, lo repetido y los bancos de ejemplos.
2. **La fidelidad es más estricta.** Las causas, los contrastes y las valoraciones también cuentan como contenido, y solo se escriben si están en la fuente. Así se evita que el texto suene mejor a costa de añadir cosas.
3. **Solo pone los conectores que hacen falta, y al principio de la frase.** Se pone uno si al quitarlo se pierde una relación que la fuente dice o da a entender, se elige según el matiz ("eso sí", "de momento", "en cualquier caso"...) y no se abren dos frases seguidas con conector. Además, abre la frase aunque en el borrador fuera un inciso: "Sin embargo, el plazo sigue abierto" en lugar de "El plazo, sin embargo, sigue abierto". Así queda a la vista cómo se enlaza con la anterior.
4. **La regla contra los eslóganes se ha reforzado.** La frase que solo sentencia se elimina entera, porque al integrarla en otra el eslogan seguía ahí. La que aporta un hecho, una decisión o una consecuencia se conserva. También incluye las coletillas finales del tipo "y quien acaba de llegar lo ve mejor que nadie".
5. **Cada género tiene su estructura.** El informe empieza por la recomendación, el correo explica qué ha pasado antes de pedir y los artículos con varios bloques llevan apartados.
6. **Distingue entre partir de notas y partir de un tema.** Con notas, desarrolla las abreviaturas sin añadir nada. Con un tema, aporta detalles concretos, pero no inventa cifras ni anécdotas.
7. **Es más sencilla de usar.** Desaparecen los cinco modos y la revisión final. Se activa a mano con `/writing:espanol-natural` y se aplica al resto de la sesión.
8. **Cada frase pasa la prueba de decirla en voz alta.** Recupera la prueba de naturalidad de la original y la concreta: verbo directo en lugar de "lo que decide X es Y", "pero" donde una "y" esconde un contraste, frases desplegadas y hechos en orden.
9. **Ya no contiene nombres de clientes ni de proyectos.** Los ejemplos de la original citaban un proyecto real, su ubicación y a nuestra empresa. Ahora son genéricos, así que la skill se puede publicar y usar en cualquier proyecto.

## Qué han mostrado las pruebas

- **Fidelidad.** En 12 textos con una versión anterior de la skill no hubo fallos graves, frente a 4 en otros 12 de Claude sin ella.
- **Escribir directamente o reescribir después.** En cinco parejas a ciegas quedaron empatadas. Reescribir gustó más al partir de un tema, y escribir directamente, al partir de notas. La skill mantiene la escritura directa, que gasta la mitad de tokens.
- **Frente a la original, a ciegas.** En nueve fragmentos de un artículo, la original ganó en cinco, la versión anterior de `espanol-natural` en tres y una variante que reescribía más frases en uno. Lo que gustaba de la original eran las frases que empiezan por su enlace con la anterior, no que cambiara más cosas.
- **Después del ajuste de los conectores.** Comprobado con recuentos y lectura, sin votación. En el mismo artículo, entre el 13 % y el 17 % de las frases empiezan por un conector, frente al 12-19 % de la original y al 5-6 % de la versión anterior. En otro artículo, el 9-10 % frente al 7-10 % de la original. En un informe breve sale más alto, el 25-38 % frente al 10-18 %, aunque son solo tres a cinco frases.

- **Después de añadir la prueba en voz alta.** Tres reescrituras del mismo artículo, evaluadas por subagentes con los textos sin identificar. De 18 puntos en los que el autor prefería la original, la versión nueva cumple entre 11 y 13, la anterior 3 y la original 17. En naturalidad global, las nuevas quedaron primera, segunda y cuarta, la original tercera y la anterior última. No hubo fallos graves de fidelidad en ese artículo. En otro distinto hubo uno discutible: el cierre perdió parte de su conclusión.

Esta última comparación la han hecho modelos, no lectores. No hemos vuelto a votar a ciegas, así que no podemos afirmar que la nueva versión guste más que la original.
