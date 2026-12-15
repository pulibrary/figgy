namespace :figgy do
  namespace :bulk do
    desc "Update is_portion from CSV with is_portion and URL columns"
    task update_is_portion: :environment do
      csv_path = ENV["CSV_PATH"]
      abort "usage: CSV_PATH=[csv_path] rake figgy:bulk:update_is_portion" unless csv_path
      updater = PortionNoteUpdater.new(csv_path: csv_path)
      count = updater.run!
      puts "Successfully updated #{count} resources."
    end
  end
end
