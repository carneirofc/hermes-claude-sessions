const split = (names: string): readonly string[] => names.trim().split(/\s+/)

export const GIVEN = split(`
  Ada Albin Alma Anouk Anselm Arlo Astrid Augustin Barnaby Basil Beatrix Benno Birgit Bruno Calla Caspian Cato
  Cecily Clement Clio Cosmo Cyprian Dagny Delphine Desmond Dorothea Edda Edmund Elowen Emil Enzo Ersilia Esme
  Fabian Faye Felix Fern Flora Franka Gideon Greta Gustav Hattie Hedda Henrik Hester Hugo Ida Ignatius Imogen
  Ines Ingrid Iris Ivo Jasper Jonas Josefa Juno Kasper Kit Lars Leonie Leopold Linus Lorenz Lotte Lucian Mabel
  Magnus Maren Mathilde Maude Milo Minerva Moritz Nadia Nell Nestor Odette Olive Orson Oskar Ottoline Otto
  Paloma Percy Petra Phineas Pilar Quentin Ramona Remy Rosalind Rufus Sabine Saskia Selma Sibyl Silas Soren
  Stellan Sunniva Tamsin Thea Theo Tobias Ursula Valentin Vera Vesper Viggo Viola Wanda Wilhelmina Willa Winifred
  Wolfgang Xenia Yara Yorick Zelda Zeno
`)

export const FAMILY = split(`
  Ashdown Barrow Birch Bramble Brandt Cobb Crane Dunmore Fennel Finch Flint Fogg Frost Gable Garnet Grove Hale
  Hawthorn Heron Hollis Kettle Kestrel Larkin Lomax Marsh Merrow Moss Nettle Oakes Pepper Pike Plume Quill Rook
  Rowe Sable Sedge Slate Sparrow Stone Tallow Teasdale Thistle Thorne Umber Vale Wick Winter Wren Yarrow
`)
